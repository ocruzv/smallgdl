import { splitTerrain } from "./terrain-tiles.mjs";
import { applyMetropolitanAssets } from "./metropolitan-assets.mjs";
import { plane } from "../src/core/projection.js";
import { build } from "esbuild";
import { gunzipSync, gzipSync } from "node:zlib";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdir, readFile } from "node:fs/promises";
import { root, outputDir, assetsDir, zonesDir } from "./paths.mjs";
import { applyZones, placeOptions, readZones, zoneCredits } from "./zones.mjs";
import { amendBuildingCell } from "./building-cells.mjs";
import { splitDepth } from "./depth-tiles.mjs";
import { splitSpatialGroups } from "./spatial-groups.mjs";
import { digest, lock, atomicFile, visitPack } from "./assets.mjs";

// Keep resource URLs relative to the document so the very same export runs under / or /mapa/.
const readAtlasJSON = (data) =>
  JSON.parse(gunzipSync(data), (_key, value) =>
    typeof value === "string" && value.startsWith("/atlas/") ? "." + value : value,
  );

export async function buildAtlas({
  output = outputDir,
  source = assetsDir,
  zones = zonesDir,
  liveFlights = false,
} = {}) {
  const collections = await readZones(zones);
  const target = join(output, "atlas");
  await mkdir(target, { recursive: true });
  const compiled = await build({
    entryPoints: [join(root, "src/boot.js")],
    bundle: true,
    format: "iife",
    target: "es2022",
    write: false,
    minify: true,
    legalComments: "none",
    logLevel: "silent",
  });
  const original = new Map();
  await visitPack(source, async (name, data) => {
    if (name === lock.scene || name === lock.art) original.set(name, readAtlasJSON(data));
    else if (resolve(source) !== resolve(target)) await atomicFile(join(target, name), data);
  });
  async function emit(prefix, ext, data) {
    const name = prefix + digest(data).slice(0, 18) + ext;
    await atomicFile(join(target, name), data);
    return "./atlas/" + name;
  }
  const scene = original.get(lock.scene),
    art = original.get(lock.art),
    artwork = new Map();
  for (const z of collections) {
    const images = z.places.filter((p) => p.art).map((p) => [p.id, p.art]);
    for (const p of z.places)
      if (p.art?.thumbnail) images.push(["udg-mini-" + p.id, { file: p.art.thumbnail }]);
    if (z.ground) images.push(["zone-ground-" + z.id, z.ground]);
    for (const [key, asset] of images) {
      const data = await readFile(join(zones, z.id, asset.file));
      artwork.set(key, await emit("", "." + asset.file.split(".").at(-1), data));
    }
  }
  let depthSource = join(source, art.metro.depth.split("/").at(-1));
  if (collections.some((zone) => zone.id === "centro-historico")) {
    const centreDir = join(zones, "centro-historico");
    const plates = join(centreDir, "mosaicos");
    const edits = JSON.parse(await readFile(join(centreDir, "edificios-metro.json"), "utf8"));
    for (const [key, changes] of Object.entries(edits)) {
      const cell = art.metro.cells[key];
      if (!cell?.[0]) throw Error("Falta la celda metropolitana " + key);
      const file = await readFile(join(source, cell[0].split("/").at(-1)));
      cell[0] = await emit("edificios-", ".bin", amendBuildingCell(file, changes));
    }
    const life = JSON.parse(await readFile(join(centreDir, "vida-barrios.json"), "utf8"));
    scene.neighbourhoodFronts = life.fronts;
    for (const [cell, walks] of Object.entries(life.walks))
      (scene.streetLife.cells[cell] ??= []).push(...walks);
    art.metro.art["fachadas-colonias"] = await emit(
      "",
      ".webp",
      await readFile(join(centreDir, "fachadas-colonias.webp")),
    );
    art.metro.art["fachadas-barrios"] = await emit(
      "",
      ".webp",
      await readFile(join(centreDir, "fachadas-barrios.webp")),
    );
    const panoramaDir = join(centreDir, "panorama-barrios");
    const panoramaTiles = JSON.parse(await readFile(join(panoramaDir, "indice.json"), "utf8"));
    for (const [key, file] of Object.entries(panoramaTiles)) {
      if (
        !Object.hasOwn(art.metro.panoramaTiles, key) ||
        !/^\d+_\d+-[a-f0-9]{12}\.webp$/.test(file) ||
        !file.startsWith(key + "-")
      )
        throw Error("Mosaico metropolitano inválido en " + key);
      art.metro.panoramaTiles[key] = await emit("", ".webp", await readFile(join(panoramaDir, file)));
    }
    const replacements = JSON.parse(await readFile(join(plates, "indice.json"), "utf8"));
    const compactDir = join(centreDir, "detalle-avif");
    const compact = JSON.parse(await readFile(join(compactDir, "indice.json"), "utf8"));
    const partsDir = join(centreDir, "fragmentos");
    const parts = JSON.parse(await readFile(join(partsDir, "indice.json")));
    art.metro.arrivalOverview = await emit("", ".webp", await readFile(join(centreDir, "llegada.webp")));
    const arrivals = JSON.parse(await readFile(join(partsDir, "llegadas.json")));
    art.landings = await Promise.all(
      arrivals.map(async ({ file, ...rect }) => ({
        ...rect,
        src: await emit("", ".avif", await readFile(join(partsDir, file))),
      })),
    );
    const originals = new Map(art.tiles.map((tile) => [tile.x + "," + tile.y, tile]));
    for (const { x, y, file, medium } of replacements.tiles) {
      const key = x + "," + y;
      const tile = originals.get(key);
      if (!tile || !/^cuadro-[0-9]+-[0-9]+-[a-f0-9]{12}\.webp$/.test(file))
        throw Error("Mosaico del Centro inválido o duplicado en " + key);
      tile.image = await emit("", ".webp", await readFile(join(plates, file)));
      if (!/^media-[a-f0-9]{12}\.webp$/.test(medium)) throw Error("Mosaico intermedio inválido en " + key);
      if (compact[file]) {
        if (!/^[0-9a-f]{12}\.avif$/.test(compact[file])) throw Error("Lámina AVIF inválida");
        tile.compact = await emit("", ".avif", await readFile(join(compactDir, compact[file])));
      }
      if (!Array.isArray(parts[file]) || parts[file].length !== 16)
        throw Error("Faltan fragmentos para " + file);
      tile.parts = await Promise.all(
        parts[file].map(async (name) => {
          if (!/^[0-9a-f]{12}\.webp$/.test(name)) throw Error("Fragmento inválido");
          return emit("", ".webp", await readFile(join(partsDir, name)));
        }),
      );
      tile.medium = await emit("", ".webp", await readFile(join(plates, medium)));
      originals.delete(key);
    }
    const decks = new Set(replacements.bridges);
    for (const crossing of scene.crossings) if (decks.has(crossing.id)) crossing.paintedDeck = true;
    depthSource = join(plates, "profundidad.bin");
    if (!/^panorama-[a-f0-9]{12}\.webp$/.test(replacements.panorama))
      throw Error("Panorama del Centro inválido");
    art.preview = await emit("", ".webp", await readFile(join(plates, replacements.preview)));
    art.overview = await emit("", ".webp", await readFile(join(plates, replacements.panorama)));
  }
  applyZones(collections, scene, art.metro, artwork);
  const pack = (object) => gzipSync(JSON.stringify(object), { level: 7 });
  // The slope mask is small enough to decide whether a view needs a full elevation grid.
  for (const grid of scene.topography.grids) {
    const samples = gunzipSync(await readFile(join(source, grid.samples.split("/").at(-1))));
    const mask = samples.subarray(3 * grid.w * grid.h);
    if (mask.length !== grid.mw * grid.mh) throw Error("Máscara de relieve incompleta");
    grid.mask = mask.toString("base64");
    await splitTerrain(grid, samples, (data) => emit("relieve-", ".bin", data));
  }
  art.metro.depth = await splitDepth(await readFile(depthSource), (data) =>
    emit("profundidad-", ".bin", data),
  );
  scene.streetIndex = await emit("calles-", ".bin", pack(scene.streets));
  delete scene.streets;
  const regionalDir = join(root, "data/metropolis");
  art.metro.art["fachadas-metropolitanas"] = await emit(
    "",
    ".webp",
    await readFile(join(regionalDir, "fachadas.webp")),
  );
  art.metro.art["entorno-red"] = await emit("", ".webp", await readFile(join(regionalDir, "valle.webp")));
  art.metro.valleyBounds = [-26624, -34816, 25600, 25600];
  for (const [field, file] of Object.entries({
    overview: "ciudad.webp",
    arrivalOverview: "llegada.webp",
    valleyOverview: "valle-oblicuo.webp",
  }))
    art.metro[field] = await emit("", ".webp", await readFile(join(regionalDir, file)));
  for (const [field, folder] of [
    ["panoramaExterior", "panorama"],
    ["panoramaLejano", "panorama-lejano"],
  ]) {
    const files = JSON.parse(await readFile(join(regionalDir, folder, "indice.json")));
    art.metro[field] = Object.fromEntries(
      await Promise.all(
        Object.entries(files).map(async ([key, file]) => [
          key,
          await emit("", ".webp", await readFile(join(regionalDir, folder, file))),
        ]),
      ),
    );
  }
  art.metro.art["muestras-cubiertas"] = await emit(
    "",
    ".webp",
    await readFile(join(regionalDir, "cubiertas.webp")),
  );
  art.metro.art["entorno-mini"] = await emit(
    "",
    ".webp",
    await readFile(join(regionalDir, "valle-mini.webp")),
  );
  const miniDir = join(regionalDir, "miniaturas");
  for (const [name, file] of Object.entries(JSON.parse(await readFile(join(miniDir, "indice.json")))))
    if (!art.metro.art[name])
      art.metro.art[name] = await emit("", ".webp", await readFile(join(miniDir, file)));
  const soilDir = join(regionalDir, "suelo");
  const soil = JSON.parse(await readFile(join(soilDir, "indice.json")));
  for (const [key, name] of Object.entries(soil.files))
    soil.files[key] = await emit("", ".webp", await readFile(join(soilDir, name)));
  art.metro.valleyTiles = soil;
  const outskirts = await applyMetropolitanAssets(art.metro, regionalDir, target, emit);
  await splitSpatialGroups(scene, art.metro, (cells) => emit("barrio-", ".bin", pack(cells)), outskirts);
  // Superseded by the integrated Mi Tren / Mi Macro tracks and stations.
  delete scene.routes;
  delete scene.stops;
  delete scene.tunnel;
  // Keep names, perimeters and occluding buildings available immediately.
  // Paths, courts and landscaping are only needed for visible parks and squares.
  const gardens = new Map();
  for (const site of scene.civic.sites) {
    const detail = site.d.filter((d) => d.k !== "hall");
    if (!detail.length) continue;
    const key = site.p.map((x) => Math.floor(x / 4096)).join("_");
    if (!gardens.has(key)) gardens.set(key, []);
    gardens.get(key).push([site.id, detail]);
    site.d = site.d.filter((d) => d.k === "hall");
    site.detail = key;
  }
  scene.civic.details = Object.fromEntries(
    await Promise.all(
      [...gardens].map(async ([key, rows]) => [key, await emit("jardines-", ".bin", pack(rows))]),
    ),
  );
  // Keep every experimental resource out of the initial scene and the real city renderer.
  const directory = join(root, "tools/centro");
  const centre = readAtlasJSON(await readFile(join(directory, "geometria.json.gz")));
  const extra = readAtlasJSON(await readFile(join(directory, "complemento.json.gz")));
  const { buildings, streets, areas, trees, plates, bounds, life } = centre;
  const branch = await build({
    entryPoints: [join(root, "src/universes/main.js")],
    bundle: true,
    format: "esm",
    target: "es2022",
    minify: true,
    write: false,
    loader: { ".css": "text" },
  });
  const sprites = [
    ...Object.keys(plates),
    "laurel",
    "jacaranda",
    "citrus",
    "palm",
    "kiosk",
    "facade0",
    "facade1",
    "facade2",
    "facade3",
  ];
  art.universes = {
    entry: await emit("universos-", ".js", branch.outputFiles[0].contents),
    map: await emit(
      "manzanas-",
      ".bin",
      pack({
        buildings: buildings.concat(extra),
        streets,
        areas: [...areas, ["paving", life.paving]],
        trees,
        plates,
        bounds,
        kiosk: life.props.kiosk.point,
      }),
    ),
    sprites: Object.fromEntries(
      await Promise.all(
        sprites.map(async (name) => [
          name,
          await emit("", ".webp", await readFile(join(directory, "materiales", name + ".webp"))),
        ]),
      ),
    ),
  };
  const config = {
    arrivalCentre: plane(scene.landmarks.cathedral),
    poster:
      "data:image/webp;base64," +
      (await readFile(join(regionalDir, "primer-vistazo.webp"))).toString("base64"),
    scene: await emit("scene-data-", ".bin", pack(scene)),
    art: await emit("art-inputs-", ".bin", pack(art)),
    liveFlights,
  };
  const entry = await emit("mapa-", ".js", compiled.outputFiles[0].contents);
  const html = await readFile(join(root, "src/ui/index.html"), "utf8");
  const css = await readFile(join(root, "src/ui/map.css"), "utf8");
  const replacements = {
    OPENING_JS: (
      await build({
        entryPoints: [join(root, "src/opening.js")],
        bundle: true,
        format: "iife",
        minify: true,
        write: false,
      })
    ).outputFiles[0].text,
    ARRIVAL_IMAGE: art.metro.arrivalOverview,
    MAP_CSS: css.trim(),
    PRELOADS:
      [config.scene, config.art]
        .map((url) => '<link rel="preload" as="fetch" crossorigin href="' + url + '">')
        .join("\n") +
      (art.preview
        ? '\n<link rel="preload" as="image" href="' +
          art.preview +
          '" media="(prefers-reduced-motion: reduce)">'
        : ""),
    PLACE_OPTIONS: placeOptions(collections),
    ZONE_CREDITS: zoneCredits(collections),
    CONFIG: JSON.stringify(config),
    ENTRY: entry,
  };
  const shell = html.replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => {
    if (!Object.hasOwn(replacements, key)) throw Error("Marcador desconocido " + key);
    return replacements[key];
  });
  await atomicFile(join(output, "index.html"), shell);
  return { shell, config, entry, places: collections.reduce((n, z) => n + z.places.length, 0) };
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { places } = await buildAtlas({ liveFlights: process.argv.includes("--live-flights") });
  console.log("Atlas listo: " + places + " lugares en " + outputDir);
}
