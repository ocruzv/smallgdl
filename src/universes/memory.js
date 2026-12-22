// Keep the toy city local, versioned and isolated from the real atlas and its postcards.
const prefix = "smallgdl.worlds.v1.";
const local = new Map();
function read(key) {
  if (local.has(key)) return local.get(key);
  try {
    return JSON.parse(window.localStorage.getItem(prefix + key));
  } catch {
    return local.get(key);
  }
}
export function remember(key, value) {
  local.set(key, value);
  try {
    window.localStorage.setItem(prefix + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export const unlocked = () => read("luna") === true;
export const memoryKey = ({ id, seed }) => id + "." + seed;
export function memories(state) {
  const raw = read(memoryKey(state));
  const valid = (a, fn, n) => (Array.isArray(a) ? a.filter(fn).slice(-n) : []);
  const validPoint = (p) =>
    Array.isArray(p) && p.length === 2 && p.every((x) => Number.isFinite(x) && Math.abs(x) < 1e8);
  return {
    dog: raw?.dog === true,
    cafe: raw?.cafe === true,
    found: [...new Set(valid(raw?.found, (i) => Number.isInteger(i) && i >= 0 && i < 7, 7))],
    roofs: valid(raw?.roofs, Number.isInteger, 48),
    items: valid(
      raw?.items,
      (a) => validPoint(a?.p) && ["tree", "bike"].includes(a.kind) && Number.isInteger(a.day),
      80,
    ),
    last: validPoint(raw?.last) ? raw.last : null,
  };
}
