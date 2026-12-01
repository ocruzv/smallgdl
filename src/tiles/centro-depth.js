import { resourceURL } from "../data/resources.js";

// Sample only the tiles touched by a visible actor. Missing bytes mean the silhouette is still loading.
export function centroDepth({ width, height, size, urls }, redraw) {
  const columns = Math.ceil(width / size),
    tiles = new Array(urls.length);
  const pending = new Set();
  function at(x, y) {
    if (x < 0 || y < 0 || x >= width || y >= height) return 0;
    const col = Math.floor(x / size),
      row = Math.floor(y / size),
      index = row * columns + col;
    if (!urls[index]) return 0;
    const w = Math.min(size, width - col * size);
    const bytes = tiles[index];
    if (bytes) return bytes[(y - row * size) * w + x - col * size];
    if (bytes === undefined) {
      tiles[index] = null;
      const request = fetch(resourceURL(urls[index]))
        .then(async (response) => {
          if (!response.ok) throw Error("No se pudo cargar la profundidad");
          const buffer = await new Response(
            response.body.pipeThrough(new DecompressionStream("gzip")),
          ).arrayBuffer();
          if (buffer.byteLength !== w * Math.min(size, height - row * size))
            throw Error("Profundidad incompleta");
          tiles[index] = new Uint8Array(buffer);
          redraw();
        })
        .catch(() => {
          setTimeout(() => {
            delete tiles[index];
            redraw();
          }, 4000);
        })
        .finally(() => pending.delete(request));
      pending.add(request);
    }
  }
  return { at, ready: () => Promise.all([...pending]) };
}
