import { inversePlane, plane } from "../core/projection.js";
import { rand, hash, block, blockSize, parcel, design, river } from "./model.js";
const width = {
  residential: 8,
  primary: 14,
  secondary: 11,
  service: 4,
  pedestrian: 6,
  footway: 2.5,
  path: 2.2,
  busway: 7,
};
const intersects = ([l, t, r, b], [x, y, u, v]) => l <= u && r >= x && t <= v && b >= y;
function lineFeature(type, kind, points, w) {
  const p = points.map((a) => plane(a));
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const [x, y] of p) {
    l = Math.min(l, x);
    t = Math.min(t, y);
    r = Math.max(r, x);
    b = Math.max(b, y);
  }
  return {
    type,
    kind,
    p,
    w: w || width[kind] || 6,
    walk: ["pedestrian", "footway", "path"].includes(kind),
    bounds: [l - 12, t - 12, r + 12, b + 12],
  };
}
function tree(point) {
  const p = plane(point),
    [x, y] = p;
  return { type: "tree", p, id: hash(0, x * 8, y * 8), bounds: [x - 12, y - 24, x + 12, y + 2] };
}
const close = (ring) =>
  ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1] ? ring : [...ring, ring[0]];
const zone = (bounds, step, fn) => {
  const [x, y, r, b] = bounds;
  for (let i = Math.floor(x / step); i <= Math.floor(r / step); i++)
    for (let j = Math.floor(y / step); j <= Math.floor(b / step); j++) fn(i, j);
};
function range([l, t, r, b]) {
  const a = inversePlane(l, b),
    c = inversePlane(r, t),
    d = inversePlane(r, b),
    e = inversePlane(l, t);
  return [a[0], d[1], c[0], e[1]];
}
function index(data) {
  const chunks = new Map();
  function add(item) {
    zone(item.bounds, 144, (i, j) => {
      const key = i + "," + j;
      if (!chunks.has(key)) chunks.set(key, []);
      chunks.get(key).push(item);
    });
  }
  for (const [outer, inner, h, , hero, station] of data.buildings)
    if (!hero && !station && h >= 1) add(parcel(outer, inner, h));
  for (const [kind, points] of data.streets) add(lineFeature("road", kind, points));
  for (const [kind, points] of data.areas) add(lineFeature("area", kind, points));
  for (const p of data.trees) add(tree(p));
  return (rect, visit) => {
    const seen = new Set();
    zone(rect, 144, (i, j) => {
      for (const obj of chunks.get(i + "," + j) || [])
        if (!seen.has(obj)) {
          seen.add(obj);
          visit(obj);
        }
    });
  };
}
let loading;
async function decode(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}
export function loadAtlas(host) {
  if (!loading)
    loading = Promise.all([
      host.readManifest(host.resources.map),
      Promise.all(
        Object.entries(host.resources.sprites).map(async ([name, url]) => [
          name,
          await decode(host.resourceURL(url)),
        ]),
      ),
    ])
      .then(([data, images]) => ({
        select: index(data),
        plates: data.plates,
        kiosk: data.kiosk,
        bounds: data.bounds,
        art: Object.fromEntries(images),
      }))
      .catch((e) => {
        loading = null;
        throw e;
      });
  return loading;
}
export function landscape(host, atlas, invalidate) {
  const { metro, metroCell, roadWidths } = host;
  const [[left, bottom], [right, top]] = atlas.bounds;
  const central = ([x, y]) => x > left && x < right && y > bottom && y < top;
  const cells = new WeakMap(),
    blocks = new Map(),
    requested = new Set();
  const art = { ...atlas.art };
  let signature, cache;
  function outside(cell) {
    let record = cells.get(cell);
    if (!record || record.trees !== cell.trees) {
      const list = [];
      for (const model of cell.models) {
        if (central(model.mid) || model.openShelter) continue;
        const [outer, ...inner] = model.rings.map(close);
        list.push(parcel([outer], inner, model.h));
      }
      for (const [points, type] of cell.roads)
        if (points.length > 1 && !points.every(central))
          list.push(lineFeature("road", type >= 10 ? "footway" : "street", points, roadWidths[type]));
      for (const p of cell.trees) if (!central(p)) list.push(tree(p));
      record = { list, trees: cell.trees };
      cells.set(cell, record);
    }
    return record.list;
  }
  function infinite(i, j, seed) {
    const key = i + "," + j;
    if (!blocks.has(key)) {
      const { plots, trees, roads, park } = block(i, j, seed);
      const list = [
        ...plots,
        ...trees.map(tree),
        ...roads.map((p) => lineFeature("road", "residential", p, 10)),
      ];
      if (park) list.push(lineFeature("area", "green", park));
      blocks.set(key, list);
      if (blocks.size > 220) blocks.delete(blocks.keys().next().value);
    }
    return blocks.get(key);
  }
  return (rect, state) => {
    if (signature !== state.id + state.seed) {
      signature = state.id + state.seed;
      cache = new WeakMap();
      blocks.clear();
    }
    const layers = { art, house: [], road: [], area: [], tree: [], place: [] };
    function visit(o) {
      if (!intersects(o.bounds, rect)) return;
      let item = cache.get(o);
      if (!item) {
        item = o;
        if (o.type === "house") item = design(o, state);
        if (o.type === "tree") {
          const r = rand(o.id ^ state.seed),
            purple = state.id === "jacarandas" ? 0.95 : state.id === "jardin" ? 0.48 : 0.12;
          item = {
            ...o,
            depth: o.p[1],
            born: r() * 0.85,
            w: (6 + r() * 6) * (state.id === "ruinas" ? 1.6 : 1),
            key: r() < purple ? "jacaranda" : r() < 0.57 ? "laurel" : r() < 0.92 ? "citrus" : "palm",
          };
        }
        cache.set(o, item);
      }
      if (state.id === "rio" && (o.type === "house" || o.type === "tree")) {
        const [x, y] = inversePlane(...o.p);
        if (Math.abs(x - river(y)) < 17 && Math.abs(y) < 900) return;
      }
      layers[item.type].push(item);
    }
    const [l, t, r, b] = rect;
    const ground = range([l - 30, t - 30, r + 30, b + 110]);
    if (state.id === "infinita") {
      zone(ground, blockSize, (i, j) => infinite(i, j, state.seed).forEach(visit));
      return layers;
    }
    atlas.select(rect, visit);
    host.beginFrame();
    zone(ground, 512, (i, j) => {
      if (central([i * 512, j * 512]) && central([i * 512 + 512, j * 512 + 512])) return;
      const cell = metroCell(i, j);
      if (cell?.ready) outside(cell).forEach(visit);
    });
    host.trim();
    if (state.id === "origen") return layers;
    function monument(key, x, y, w, h) {
      if (!intersects([x, y, x + w, y + h], rect)) return;
      if (!art[key] && !requested.has(key) && metro.art[key]) {
        requested.add(key);
        decode(host.resourceURL(metro.art[key]))
          .then((img) => {
            art[key] = img;
            invalidate();
          })
          .catch(() => requested.delete(key));
      }
      if (art[key]) layers.place.push({ type: "place", key, x, y, w, h, depth: y + h * 0.79 });
    }
    for (const [key, p] of Object.entries(atlas.plates)) monument(key, p.left, p.top, p.width, p.height);
    const [u, v] = plane(atlas.kiosk),
      h = (14 * art.kiosk.height) / art.kiosk.width;
    monument("kiosk", u - 7, v - h, 14, h);
    for (const key of [
      "minerva",
      "jalisco",
      "estadio-akron",
      "basilica",
      "expiatorio",
      "parian",
      "arcos",
      "musa",
    ])
      if (metro.plates[key]) monument(key, ...metro.plates[key]);
    return layers;
  };
}
