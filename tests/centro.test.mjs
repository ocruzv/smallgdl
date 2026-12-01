import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { plane } from "../src/core/projection.js";

const plates = new URL("../zones/centro-historico/mosaicos/", import.meta.url);

test("el panorama y los mosaicos del Centro coinciden con su índice", async () => {
  const { tiles, panorama } = JSON.parse(await readFile(new URL("indice.json", plates)));
  assert.equal(new Set(tiles.map((t) => t.x + "," + t.y)).size, tiles.length);
  for (const file of [panorama, ...tiles.map((t) => t.file)]) {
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
