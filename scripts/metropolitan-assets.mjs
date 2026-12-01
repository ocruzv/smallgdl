import { readFile } from "node:fs/promises";
import { join, basename } from "node:path";
import { inflateSync, deflateSync } from "node:zlib";

export async function* metropolitanRecords(dir, kind) {
  const base = join(dir, kind);
  const names = JSON.parse(await readFile(join(base, "indice.json")));
  for (const name of names) {
    const data = await readFile(join(base, name));
    for (let offset = 0; offset < data.length; ) {
      const i = data.readInt16LE(offset),
        j = data.readInt16LE(offset + 2),
        length = data.readUInt32LE(offset + 4);
      offset += 8;
      if (offset + length > data.length) throw Error("Paquete metropolitano incompleto: " + name);
      yield { i, j, key: i + "_" + j, data: data.subarray(offset, offset + length) };
      offset += length;
    }
  }
}
function streams(buf) {
  let offset = 12;
  return Array.from({ length: 3 }, (_, i) => {
    const len = buf.readUInt32LE(i * 4),
      bytes = buf.subarray(offset, offset + len);
    offset += len;
    return bytes.length ? inflateSync(bytes) : Buffer.alloc(0);
  });
}
function pack(parts) {
  const head = Buffer.alloc(12);
  const blocks = parts.map((data, i) => {
    const block = data.length ? deflateSync(data) : data;
    head.writeUInt32LE(block.length, 4 * i);
    return block;
  });
  return Buffer.concat([head, ...blocks]);
}
// Normalise merged cells to local half-metres. This preserves all original ring and material indices.
function translateAndStyle(geometry, materials, dx, dy, lookups) {
  let at = 0,
    idx = 0;
  while (at < geometry.length) {
    const h = geometry.readInt16LE(at),
      rings = geometry.readUInt16LE(at + 2);
    at += 4;
    let l = Infinity,
      b = Infinity,
      r = -Infinity,
      t = -Infinity,
      points = 0;
    for (let n = 0; n < rings; n++) {
      const count = geometry.readUInt16LE(at);
      at += 2;
      if (!n) points = count;
      for (let v = 0; v < count; v++, at += 4) {
        const x = geometry.readInt16LE(at),
          y = geometry.readInt16LE(at + 2);
        if (!n && lookups) {
          l = Math.min(l, x);
          r = Math.max(r, x);
          b = Math.min(b, y);
          t = Math.max(t, y);
        }
        geometry.writeInt16LE(x - dx, at);
        geometry.writeInt16LE(y - dy, at + 2);
      }
    }
    if (h < 0 || points < 3) continue;
    const style = lookups?.get(l + r + "," + (b + t));
    if (style !== undefined && materials[idx * 3 + 2] !== 5) materials[idx * 3 + 2] = 8 + style;
    idx++;
  }
  if (materials.length !== idx * 3) throw Error("Fachadas fuera de orden en la celda");
}
export async function applyMetropolitanAssets(metro, dir, target, emit) {
  const original = new Set(Object.keys(metro.cells)),
    cells = new Map();
  for (const kind of ["exterior", "catastro", "usos"]) {
    for await (const item of metropolitanRecords(dir, kind)) {
      let row = cells.get(item.key);
      if (!row) cells.set(item.key, (row = { i: item.i, j: item.j }));
      row[kind] = item.data;
    }
  }
  const relative = new Set();
  for (const [key, row] of cells) {
    const rec = (metro.cells[key] ??= [null, null, 0]);
    let parts;
    if (rec[0]) {
      parts = streams(await readFile(join(target, basename(rec[0]))));
      const uses = row.usos && new Map(JSON.parse(row.usos).map(([x, y, s]) => [x + "," + y, s]));
      translateAndStyle(parts[0], parts[1], row.i * 1024, row.j * 1024, uses);
    } else parts = [Buffer.alloc(0), Buffer.alloc(0), Buffer.alloc(0)];
    for (const extra of [row.exterior, row.catastro])
      if (extra) {
        const [geometry, materials] = streams(extra);
        parts[0] = Buffer.concat([parts[0], geometry]);
        parts[1] = Buffer.concat([parts[1], materials]);
      }
    if (!parts[0].length) continue;
    rec[0] = await emit("tejido-", ".bin", pack(parts));
    relative.add(key);
  }
  for await (const { key, data } of metropolitanRecords(dir, "ortofotos")) {
    const rec = (metro.cells[key] ??= [null, null, 0]);
    rec[1] = await emit("", ".webp", data.subarray(1));
    rec[2] = Math.max(rec[2] || 0, data[0] / 255);
  }
  for await (const { key, data } of metropolitanRecords(dir, "arbolado")) {
    const rec = (metro.cells[key] ??= [null, null, 0]);
    (rec[3] ??= []).push(...JSON.parse(data));
  }
  metro.relativeCells = Object.fromEntries([...relative].filter((k) => original.has(k)).map((k) => [k, true]));
  // Outlying geometry uses local vertices. Its URLs travel with the traffic and pedestrian group.
  return new Set(Object.keys(metro.cells).filter((k) => !original.has(k)));
}
