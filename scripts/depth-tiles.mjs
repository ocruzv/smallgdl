import { gunzipSync, gzipSync } from "node:zlib";

// Each byte is a half-metre of foreground depth in the historic illustration.
export async function splitDepth(file, emit) {
  const width = 5040,
    height = 2940,
    size = 512;
  const pixels = gunzipSync(file);
  if (pixels.length !== width * height) throw Error("Dimensiones de profundidad inválidas");
  const urls = [];
  for (let y = 0; y < height; y += size) {
    for (let x = 0; x < width; x += size) {
      const w = Math.min(size, width - x),
        h = Math.min(size, height - y);
      const tile = Buffer.alloc(w * h);
      for (let row = 0; row < h; row++) {
        const start = (y + row) * width + x;
        pixels.copy(tile, row * w, start, start + w);
      }
      urls.push(tile.some(Boolean) ? await emit(gzipSync(tile, { level: 9 })) : null);
    }
  }
  return { width, height, size, urls };
}
