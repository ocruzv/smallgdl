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
  const edge = new Set();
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
        assert.ok(r <= radius + 0.072); // Coordinates are rounded to one decimetre.
        if (r > radius - 150) edge.add((Math.round((Math.atan2(y - cy, x - cx) * 4) / Math.PI) + 8) % 8);
      }
    }
  assert.equal(edge.size, 8);
  const index = frontageIndex(fronts);
  for (const [x, y, material] of fronts) {
    assert.ok(material >= 8 && material <= 11);
    assert.equal(neighbourhoodFront(index, [x / 2, y / 2], 123, 8, 1)?.shop, material);
  }
});
