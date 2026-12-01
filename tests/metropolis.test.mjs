import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { inflateSync } from "node:zlib";
import { splitSpatialGroups } from "../scripts/spatial-groups.mjs";

test("el exterior conserva coordenadas más allá del límite de un entero global de 16 bits", async () => {
  const folder = new URL("../data/metropolis/exterior/", import.meta.url);
  const files = JSON.parse(await readFile(new URL("indice.json", folder)));
  const file = files.find((n) => Math.abs(Number(n.split("_")[0])) >= 5);
  const data = await readFile(new URL(file, folder));
  let buildings = 0,
    distant = false;
  for (let offset = 0; offset < data.length; ) {
    const i = data.readInt16LE(offset),
      j = data.readInt16LE(offset + 2),
      size = data.readUInt32LE(offset + 4);
    const cell = data.subarray(offset + 8, offset + 8 + size);
    const geometry = inflateSync(cell.subarray(12, 12 + cell.readUInt32LE(0)));
    let count = 0;
    for (let k = 0; k < geometry.length; ) {
      const height = geometry.readInt16LE(k),
        rings = geometry.readUInt16LE(k + 2);
      k += 4;
      assert.ok(rings > 0);
      for (let r = 0; r < rings; r++) {
        const n = geometry.readUInt16LE(k);
        k += 2;
        for (let v = 0; v < n; v++, k += 4) {
          const x = geometry.readInt16LE(k) / 2 + i * 512,
            y = geometry.readInt16LE(k + 2) / 2 + j * 512;
          if (height > 0 && Math.max(Math.abs(x), Math.abs(y)) > 16384) distant = true;
          assert.ok(Math.hypot(x + 425.61, y - 31.84) < 30000);
        }
      }
      if (height > 0) count++;
    }
    const start = 12 + cell.readUInt32LE(0),
      length = cell.readUInt32LE(4);
    if (length) assert.equal(inflateSync(cell.subarray(start, start + length)).length, count * 3);
    buildings += count;
    offset += 8 + size;
  }
  assert.ok(buildings > 0 && distant);
});

test("el índice inicial omite la ortofoto exterior y su grupo conserva edificios y árboles", async () => {
  const scene = { civic: { edge: {} }, streetLife: { cells: {} } },
    trees = [[20000, 21000, 4]],
    cell = ["./atlas/tejido.bin", "./atlas/foto.webp", 1, trees];
  const metro = { cells: { "39_41": cell }, cars: {} };
  let group;
  await splitSpatialGroups(
    scene,
    metro,
    async (cells) => {
      group = cells;
      return "./atlas/grupo.bin";
    },
    new Set(["39_41"]),
  );
  assert.deepEqual(metro.cells, {});
  assert.deepEqual(metro.groups, { "9_10": "./atlas/grupo.bin" });
  assert.deepEqual(group["39_41"], { trees, terrain: ["./atlas/tejido.bin", "./atlas/foto.webp", 1] });
});

test("las celdas de relieve comparten alturas, luz y máscara en sus bordes", async () => {
  const { splitTerrain } = await import("../scripts/terrain-tiles.mjs"),
    { gunzipSync } = await import("node:zlib");
  const g = { w: 513, h: 257, mw: 65, mh: 33, origin: [-8192, 4096], step: 32 },
    n = g.w * g.h;
  const bytes = Buffer.alloc(n * 3 + g.mw * g.mh);
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      const k = y * g.w + x;
      bytes.writeInt16LE(x ? 1 : 1370 + y, 2 * k);
      bytes[2 * n + k] = x % 255;
    }
  for (let i = n * 3; i < bytes.length; i++) bytes[i] = i % 251;
  const data = [];
  await splitTerrain(g, bytes, async (b) => {
    data.push(gunzipSync(b));
    return data.length - 1;
  });
  const west = g.patches["0_0"],
    east = g.patches["1_0"];
  function at(grid, x, y) {
    const a = data[grid.samples],
      k = y * grid.w + x;
    let h = 0;
    for (let c = 0; c <= x; c++) h += a.readInt16LE(2 * (y * grid.w + c));
    return [h, a[2 * grid.w * grid.h + k]];
  }
  assert.deepEqual(at(west, 256, 64), at(east, 0, 64));
  assert.deepEqual(at(g.coarse, 64, 16), at(east, 0, 64));
  assert.equal(data[west.samples].at(-1), data[east.samples][3 * east.w * east.h + (east.mh - 1) * east.mw]);
});
