import { readManifest } from "./resources.js";

// A group is shared by the traffic, trees and suburban buildings at the same location.
export function spatialGroups(sources, redraw) {
  const cache = new Map();
  const pending = new Set();
  function get(i, j) {
    const key = Math.floor(i / 4) + "_" + Math.floor(j / 4),
      url = sources?.[key];
    if (!url) return;
    const entry = cache.get(key);
    if (entry) return entry.cells?.[i + "_" + j];
    const next = {};
    cache.set(key, next);
    const load = readManifest(url)
      .then((cells) => {
        next.cells = cells;
        redraw();
      })
      .catch(() => {
        setTimeout(() => {
          cache.delete(key);
          redraw();
        }, 4000);
      })
      .finally(() => pending.delete(load));
    pending.add(load);
  }
  return { get, ready: () => Promise.all([...pending]) };
}
