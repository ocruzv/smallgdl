import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { plane } from "../src/core/projection.js";

const plates = new URL("../zones/centro-historico/mosaicos/", import.meta.url);

test("el panorama y los mosaicos del Centro coinciden con su índice", async () => {
  const { tiles, panorama, preview } = JSON.parse(await readFile(new URL("indice.json", plates)));
  assert.equal(new Set(tiles.map((t) => t.x + "," + t.y)).size, tiles.length);
  for (const file of [panorama, preview, ...tiles.flatMap((t) => [t.file, t.medium])]) {
    const bytes = await readFile(new URL(file, plates));
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
    assert.ok(file.endsWith("-" + hash + ".webp"), file);
  }
});

test("el andén subterráneo no tapa la explanada de Quetzalcóatl", async () => {
  const field = gunzipSync(await readFile(new URL("profundidad.bin", plates)));
  const [u, v] = plane([217.53, 29.95]);
  assert.equal(field.length, 5040 * 2940);
  assert.equal(field[Math.round((v + 980) * 1.5) * 5040 + Math.round((u + 1620) * 1.5)], 0);
});

test("la vida de barrio llega al anillo exterior en ocho direcciones", async () => {
  const {
    cathedralCentre: [cx, cy],
    neighbourhoodRadius: radius,
    withinCentre,
    frontageIndex,
    neighbourhoodFront,
  } = await import("../src/places/barrios-centro.js");
  const { walks, fronts } = JSON.parse(
    await readFile(new URL("../zones/centro-historico/vida-barrios.json", import.meta.url)),
  );
  const walkingRadius = radius;
  // At the northeast edge the mapped urban front meets the Barranca de Huentitán.
  function outerStreet(x, y, distance, sectors) {
    const sector = (Math.round((Math.atan2(y, x) * 4) / Math.PI) + 8) % 8;
    if (distance > (sector === 1 ? 8000 : radius - 200)) sectors.add(sector);
  }
  const edge = new Set();
  const outerFronts = new Set();
  assert.equal(radius, 10000);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const point = (r) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    assert.ok(withinCentre(...point(radius - 0.01)));
    assert.equal(withinCentre(...point(radius + 0.01)), false);
  }
  for (const rows of Object.values(walks))
    for (const [bike, points, activity] of rows) {
      assert.equal(bike, 0);
      assert.ok(points.length >= 2 && [1, 2].includes(activity));
      for (const [x, y] of points) {
        const r = Math.hypot(x - cx, y - cy);
        assert.ok(r <= walkingRadius + 0.072); // Coordinates are rounded to one decimetre.
        outerStreet(x - cx, y - cy, r, edge);
      }
    }
  assert.equal(edge.size, 8);
  const index = frontageIndex(fronts);
  for (const [x, y, material] of fronts) {
    const dx = x / 2 - cx,
      dy = y / 2 - cy;
    const distance = Math.hypot(dx, dy);
    assert.ok(distance < radius + 0.36);
    outerStreet(dx, dy, distance, outerFronts);
    assert.ok(material >= 8 && material <= 11);
    assert.equal(neighbourhoodFront(index, [x / 2, y / 2], 123, 8, 1)?.shop, material);
  }
  assert.equal(outerFronts.size, 8);
});

test("la máscara descargada por partes conserva cada píxel de oclusión", async () => {
  const { splitDepth } = await import("../scripts/depth-tiles.mjs");
  const field = await readFile(new URL("profundidad.bin", plates));
  const tiles = [];
  const { width, height, size, urls } = await splitDepth(field, async (bytes) => {
    tiles.push(gunzipSync(bytes));
    return tiles.length;
  });
  const rebuilt = Buffer.alloc(width * height);
  const cols = Math.ceil(width / size);
  urls.forEach((id, index) => {
    if (id === null) return;
    const x = (index % cols) * size,
      y = Math.floor(index / cols) * size;
    const w = Math.min(size, width - x),
      h = Math.min(size, height - y);
    const pixels = tiles[id - 1];
    assert.equal(pixels.length, w * h);
    for (let row = 0; row < h; row++) pixels.copy(rebuilt, (row + y) * width + x, row * w, (row + 1) * w);
  });
  assert.deepEqual(rebuilt, gunzipSync(field));
});

test("el detalle AVIF enlaza las láminas originales y reduce sus bytes", async () => {
  const dir = new URL("../detalle-avif/", plates);
  const variants = JSON.parse(await readFile(new URL("indice.json", dir)));
  const { tiles } = JSON.parse(await readFile(new URL("indice.json", plates)));
  const sources = new Set(tiles.map((t) => t.file));
  for (const [file, compact] of Object.entries(variants)) {
    assert.ok(sources.has(file));
    const img = await readFile(new URL(compact, dir));
    assert.equal(img.toString("ascii", 4, 12), "ftypavif");
    assert.equal(compact, createHash("sha256").update(img).digest("hex").slice(0, 12) + ".avif");
    assert.ok(img.length < (await readFile(new URL(file, plates))).length);
  }
});

test("las correcciones respetan los patios, los índices de edificios y los materiales existentes", async () => {
  const { amendBuildingCell } = await import("../scripts/building-cells.mjs");
  const { deflateSync, inflateSync } = await import("node:zlib");
  const words = (values) => {
    const bytes = Buffer.alloc(values.length * 2);
    values.forEach((v, i) => bytes.writeInt16LE(v, 2 * i));
    return bytes;
  };
  const road = [-1, 1, 2, 0, 0, 50, 50];
  const building = [12, 2, 4, 0, 0, 20, 0, 20, 20, 0, 20, 3, 4, 4, 8, 4, 8, 8];
  const sections = [words([...road, ...building]), Buffer.from([4, 5, 6]), Buffer.from([11, 22])].map((b) =>
    deflateSync(b),
  );
  const header = Buffer.alloc(12);
  sections.forEach((b, i) => header.writeUInt32LE(b.length, 4 * i));
  const original = Buffer.concat([header, ...sections]);
  const add = [
    {
      height: 9,
      rings: [
        [
          [30, 30],
          [40, 30],
          [40, 40],
        ],
      ],
      front: [0, 4, 3],
    },
  ];
  const updated = amendBuildingCell(original, { heights: [[0, 12, 15]], add });
  let offset = 12;
  const unpacked = sections.map((_, i) => {
    const end = offset + updated.readUInt32LE(4 * i),
      bytes = inflateSync(updated.subarray(offset, end));
    offset = end;
    return bytes;
  });
  assert.deepEqual(unpacked[0], words([...road, 15, ...building.slice(1), 9, 1, 3, 30, 30, 40, 30, 40, 40]));
  assert.deepEqual(unpacked[1], Buffer.from([4, 5, 6, 0, 4, 3]));
  assert.deepEqual(unpacked[2], Buffer.from([11, 22]));
  assert.throws(() => amendBuildingCell(original, { heights: [[0, 13, 15]], add: [] }), /Altura incompatible/);
});

test("un acercamiento del Centro descarga únicamente los fragmentos que toca la pantalla", async () => {
  const { visibleDetail } = await import("../src/tiles/centre-detail.js");
  const tile = {
    x: -320,
    y: 0,
    image: "alta",
    medium: "media",
    parts: Array.from({ length: 16 }, (_, i) => "f" + i),
  };
  assert.deepEqual(
    visibleDetail([tile], 320, [-240, 0, -160, 160], false).map((r) => r.source),
    ["f1", "f5"],
  );
  assert.deepEqual(
    visibleDetail([tile], 320, [-320, 0, 0, 320], false).map((r) => r.source),
    ["alta"],
  );
  assert.deepEqual(
    visibleDetail([tile], 320, [-240, 0, -160, 160], true).map((r) => r.source),
    ["media"],
  );
  assert.deepEqual(visibleDetail([tile], 320, [0, 0, 80, 80], false), []);
});
