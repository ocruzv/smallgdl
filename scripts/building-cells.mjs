import { deflateSync, inflateSync } from "node:zlib";

// Geometry and material records use the same per-cell building index. Roads have negative type
// codes and do not consume a material record. The third stream indexes the original roof seams.
export function amendBuildingCell(file, changes) {
  let offset = 12;
  const streams = Array.from({ length: 3 }, (_, idx) => {
    const size = file.readUInt32LE(idx * 4),
      data = file.subarray(offset, offset + size);
    offset += size;
    return data;
  });
  const geometry = streams[0].length ? inflateSync(streams[0]) : Buffer.alloc(0);
  const heights = new Map(changes.heights.map(([idx, before, after]) => [idx, { before, after }]));
  let idx = 0;
  for (let k = 0; k < geometry.length; ) {
    const start = k,
      h = geometry.readInt16LE(k),
      rings = geometry.readUInt16LE(k + 2);
    k += 4;
    let vertices = 0;
    for (let n = 0; n < rings; n++) {
      const count = geometry.readUInt16LE(k);
      if (n === 0) vertices = count;
      k += 2 + count * 4;
    }
    if (h < 0 || vertices < 3) continue;
    if (heights.has(idx)) {
      const { before, after } = heights.get(idx);
      if (h !== before || !Number.isInteger(after) || after < 2 || after > 240)
        throw Error("Altura incompatible con el paquete cartográfico");
      geometry.writeInt16LE(after, start);
      heights.delete(idx);
    }
    idx++;
  }
  if (heights.size) throw Error("Falta el edificio indicado en la corrección de altura");
  const additions = [];
  for (const b of changes.add) {
    const words = [b.height, b.rings.length];
    for (const ring of b.rings) {
      words.push(ring.length);
      for (const [x, y] of ring) words.push(x, y);
    }
    const data = Buffer.alloc(words.length * 2);
    words.forEach((v, i) => data.writeInt16LE(v, 2 * i));
    additions.push(data);
  }
  streams[0] = deflateSync(Buffer.concat([geometry, ...additions]));
  if (additions.length) {
    const materials = streams[1].length ? inflateSync(streams[1]) : Buffer.alloc(0);
    if (materials.length !== idx * 3) throw Error("Matriz de fachadas incompleta");
    streams[1] = deflateSync(Buffer.concat([materials, ...changes.add.map((b) => Buffer.from(b.front))]));
  }
  const header = Buffer.alloc(12);
  streams.forEach((b, i) => header.writeUInt32LE(b.length, 4 * i));
  return Buffer.concat([header, ...streams]);
}
