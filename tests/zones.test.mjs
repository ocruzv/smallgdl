import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { readZones, applyZones, placeOptions } from "../scripts/zones.mjs";
import { zonesDir } from "../scripts/paths.mjs";
import { origin, plane, inversePlane, localPoint } from "../src/core/projection.js";
import { build } from "esbuild";

const place = {
  id: "mirador",
  name: "Mirador de prueba",
  coordinates: [-103.36, 20.68],
  alias: "Observatorio",
};
async function fixture(t, additions = {}) {
  const dir = await mkdtemp(join(tmpdir(), "atlas-zonas-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const folder = join(dir, "cerros");
  await mkdir(folder);
  const zone = { id: "cerros", name: "Cerros", places: [{ ...place, ...additions }] };
  const save = () => writeFile(join(folder, "zone.json"), JSON.stringify(zone));
  await save();
  return { dir, folder, zone, save };
}
test("el catálogo descubre cada carpeta y conserva las referencias históricas", async () => {
  const collections = await readZones(zonesDir),
    places = collections.flatMap((z) => z.places);
  assert.equal(new Set(places.map((p) => p.id)).size, places.length);
  for (const id of ["musa", "cathedral", "ciudad-del-sol", "acuario-zoologico", "iteso"])
    assert.ok(places.some((p) => p.id === id));
});
test("un solo punto basta para registrar, buscar por alias y navegar a un destino", async (t) => {
  const { dir } = await fixture(t, { name: "Mirador & jardín" });
  const zones = await readZones(dir);
  const scene = { metroPlaces: {}, landmarks: {}, neighborhoods: {} };
  applyZones(zones, scene, { art: {}, plates: {} }, new Map());
  const poi = scene.metroPlaces.mirador;
  assert.deepEqual(
    poi.point,
    localPoint(place.coordinates).map((n) => Math.round(n * 100) / 100),
  );
  assert.equal(poi.ring, undefined);
  assert.equal(poi.icon, "pin");
  assert.equal(poi.alias, "Observatorio");
  assert.match(placeOptions(zones), /value="mirador">Mirador &amp; jardín/);
});
test("un perímetro crea una huella seleccionable sin reservar una ilustración", async (t) => {
  const ring = [
    [-103.36, 20.68],
    [-103.361, 20.68],
    [-103.361, 20.681],
    [-103.36, 20.68],
  ];
  const { dir } = await fixture(t, { ring });
  const scene = { metroPlaces: {}, landmarks: {}, neighborhoods: {} },
    metro = { art: {}, plates: {} };
  applyZones(await readZones(dir), scene, metro, new Map());
  const result = scene.metroPlaces.mirador;
  assert.equal(result.ring.length, 4);
  assert.ok(result.bounds[2] > result.bounds[0]);
  assert.equal(result.fitGrounds, true);
  assert.deepEqual(metro.art, {});
});
test("errores de edición identifican el lugar antes de publicar", async (t) => {
  const { dir, zone, save } = await fixture(t);
  zone.places.push({ ...place });
  await save();
  await assert.rejects(readZones(dir), /duplicado/);
  zone.places.pop();
  zone.places[0].coordinates = [20, 180];
  await save();
  await assert.rejects(readZones(dir), /WGS84/);
  zone.places[0] = {
    ...place,
    ring: [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ],
  };
  await save();
  await assert.rejects(readZones(dir), /perímetro/);
  zone.places[0] = { ...place, links: [{ to: "no-existe", text: "Ver" }] };
  await save();
  await assert.rejects(readZones(dir), /enlace/);
  zone.places[0] = { ...place, art: { file: "../otro.webp", plate: [0, 0, 1, 1] } };
  await save();
  await assert.rejects(readZones(dir), /imagen/);
});
test("las coordenadas del mapa y las físicas son inversas al nivel del suelo", () => {
  assert.deepEqual(localPoint(origin), [0, 0]);
  for (const original of [
    [0, 0],
    [-425.61, 31.84],
    [10000, -10000],
  ]) {
    const xy = inversePlane(...plane(original));
    assert.ok(xy.every((n, i) => Math.abs(n - original[i]) < 1e-8));
  }
});
test("el cliente entero compila desde los módulos sin el paquete cartográfico", async () => {
  const js = await build({
    entryPoints: [fileURLToPath(new URL("../src/boot.js", import.meta.url))],
    bundle: true,
    write: false,
    format: "iife",
    logLevel: "silent",
  });
  assert.equal(js.outputFiles.length, 1);
});

test("el suelo nuevo extiende la cámara y se acredita aunque esté fuera del radio histórico", async (t) => {
  const { dir, folder, zone, save } = await fixture(t);
  zone.ground = { file: "suelo.png", bbox: [-103.71, 20.67, -103.7, 20.68], credit: "Cartografía de prueba" };
  await writeFile(
    join(folder, "suelo.png"),
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9WlIyH8AAAAASUVORK5CYII=",
      "base64",
    ),
  );
  await save();
  const zs = await readZones(dir),
    scene = { metroPlaces: {}, landmarks: { cathedral: [0, 0] }, neighborhoods: {}, topography: { tiles: [] } },
    metro = { plates: {}, art: {} };
  const assets = new Map([["zone-ground-cerros", "./atlas/fixture.png"]]);
  applyZones(zs, scene, metro, assets);
  assert.ok(scene.panRadius > 35000);
  assert.deepEqual(scene.topography.tiles[0].bounds, [
    ...localPoint(zone.ground.bbox.slice(0, 2)),
    ...localPoint(zone.ground.bbox.slice(2)),
  ]);
  assert.equal(metro.art["zone-ground-cerros"], "./atlas/fixture.png");
  const { zoneCredits } = await import("../scripts/zones.mjs");
  assert.match(zoneCredits(zs), /Cartografía de prueba/);
});

test("Parque Rojo conserva los dos jardines y el enlace al recinto anterior", async () => {
  const zone = (await readZones(zonesDir)).find((z) => z.id === "americana");
  const park = zone.places.find((p) => p.id === "parque-revolucion");
  const old = park.replacesCivic;
  const scene = {
    metroPlaces: {},
    landmarks: {},
    neighborhoods: {},
    venueRedirects: {},
    civic: { sites: [{ id: old }, { id: "otra-plaza" }] },
  };
  applyZones(
    [{ ...zone, places: [park] }],
    scene,
    { art: {}, plates: {} },
    new Map([[park.id, "./atlas/park.webp"]]),
  );
  const place = scene.metroPlaces[park.id];
  assert.equal(place.sectors.length, 2);
  assert.ok(place.excludeThroughTraffic && place.bakedTrees);
  const gap = localPoint([-103.3557, 20.67489]);
  const [north, south] = place.sectors;
  assert.ok(north.every((p) => p[1] > gap[1]) && south.every((p) => p[1] < gap[1]));
  for (const [x, y] of place.sectors.flat())
    assert.ok(x >= place.bounds[0] && y >= place.bounds[1] && x <= place.bounds[2] && y <= place.bounds[3]);
  assert.equal(scene.venueRedirects[old], park.id);
  assert.deepEqual(scene.civic.sites, [{ id: "otra-plaza" }]);
});
