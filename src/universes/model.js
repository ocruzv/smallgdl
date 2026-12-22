import { cityTime } from "../experiences/calendar.js";
import { plane, inversePlane } from "../core/projection.js";

export const worlds = {
  tianguis: ["Ciudad tianguis", "Puestos, toldos y papel picado toman las calles."],
  jacarandas: ["Las jacarandas", "Una primavera morada todo el año."],
  torres: ["Ciudad vertical", "Rascacielos entre portales de cantera."],
  jardin: ["Guadalajara jardín", "Huertos en las azoteas y bosques de bolsillo."],
  tranvia: ["Último tranvía", "Los tranvías nunca dejaron de circular."],
  rio: ["Río San Juan de Dios", "Pasea en lancha bajo los puentes de la Calzada."],
  futuro: ["Guadalajara 2077", "Monorriel elevado, cristal y luces de neón."],
  origen: ["Guadalajara 1542", "Una fundación imaginaria sobre la traza actual."],
  ruinas: ["Después del fin", "Las raíces empiezan a abrir las azoteas."],
  infinita: ["Guadalajara infinita", "Manzanas nuevas hasta donde quieras caminar."],
  luna: ["La ciudad de las campanas", "La cuarta campanada abrió una ciudad de luz."],
};
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
export const plaza = [-301, 170];
export const chapel = [-334, 189];
export const crypt = plane([-420, 1340]);
export const river = (y) => 196 + 0.51 * y + 3 * Math.sin(y / 85);
export const riverView = plane([river(-130), -130]);
export const isNight = (t) => t < 375 || t >= 1140;
export const hour = (m) =>
  [Math.floor(m / 60) % 24, Math.floor(m % 60)].map((t) => String(t).padStart(2, "0")).join(":");
export const districts = {
  centro: ["Centro Histórico", plaza, "Portales y patios de cantera", 19, 0],
  americana: ["Americana", [-1547, 1616], "Casonas, jardines y cafés", 13, 1],
  providencia: ["Providencia", plane([-3652, 2861]), "Departamentos con terrazas", 32, 2],
  andares: ["Andares", plane([-7169, 3765]), "Cristal y plazas comerciales", 75, 3],
  santa: ["Santa Tere", [-2520, 762], "Mercados, talleres y color", 10, 0],
  periferia: ["El Sauz", [122, 5202], "Ladrillo y casas que crecen por etapas", 12, 1],
  tlaquepaque: ["Tlaquepaque", [5163, 540], "Talleres de barro y teja", 9, 0],
};
export function district(p) {
  let best = 1050,
    name = "periferia";
  for (const [id, [, q]] of Object.entries(districts)) {
    const d = dist(p, q);
    if (d < best) {
      name = id;
      best = d;
    }
  }
  return name;
}
export function hash(seed, x, y) {
  let h = (seed ^ Math.imul(374761393, x) ^ Math.imul(668265263, y)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
export function rand(seed) {
  let n = seed;
  return () => hash((n += 0x9e3779b9), n >>> 8, n >>> 16) / 4294967296;
}
export function parseScene(params) {
  const opt = (key, fallback, min, max) => {
    const s = params.get(key),
      v = Number(s);
    return s?.trim() && Number.isFinite(v) && v >= min && v <= max ? Math.floor(v) : fallback;
  };
  const key = params.get("universo"),
    id = Object.hasOwn(worlds, key) ? key : "tianguis";
  const minutes = opt("reloj", ["futuro", "luna"].includes(id) ? 1250 : 970, 0, 1439);
  const values = params
    .get("cam")
    ?.split(",")
    .map((s) => (s.trim() ? Number(s) : NaN));
  const limit = id === "infinita" ? 1e8 : 9900;
  const camera =
    values?.length === 3 &&
    values.every(Number.isFinite) &&
    Math.hypot(...inversePlane(values[0], values[1])) <= limit &&
    values[2] >= 1 &&
    values[2] <= 10
      ? values
      : null;
  return {
    id,
    seed: opt("semilla", 1542, 0, 999999),
    progress: opt("avance", 100, 0, 100),
    minutes,
    rain: params.get("lluvia") === "1",
    camera,
  };
}
export function sceneHash(state, cam) {
  return (
    "#" +
    new URLSearchParams({
      universo: state.id,
      semilla: state.seed,
      avance: Math.floor(state.progress),
      reloj: Math.floor(state.minutes),
      lluvia: +state.rain,
      cam: [cam.x, cam.y, cam.z].map((x) => x.toFixed(3)).join(","),
    })
  );
}
export function design(lot, state) {
  const { seed, id } = state;
  const r = rand(hash(seed, lot.id, 31)),
    area = lot.district;
  const [, , , limit, facade] = districts[area];
  const experimental = id === "futuro" || id === "torres" || id === "luna";
  const reserve = dist(lot.p, chapel) < 90;
  const tower = !reserve && lot.w > 12 && r() < (experimental ? 0.51 : area === "andares" ? 0.43 : 0.01);
  const garden =
    (id === "origen" && r() < 0.64) ||
    (id === "jardin" && r() < 0.34) ||
    (id === "ruinas" && r() < 0.19) ||
    (area === "americana" && r() < 0.09);
  const base = area === "centro" ? lot.h : limit * (0.29 + 0.65 * r());
  const size =
    id === "origen"
      ? 3.5 + r() * 2
      : tower
        ? 29 + r() * (id === "futuro" ? 75 : 44)
        : clamp(base * (0.74 + r() * 0.52), 3.8, limit);
  const material = tower ? 3 : area === "centro" ? Number(r() > 0.68) : facade;
  const roof =
    area === "tlaquepaque" ? 0 : area === "periferia" ? [0, 6, 1][Math.floor(3 * r())] : Math.floor(r() * 8);
  // Each block grows around a stable local nucleus. No viewport or creation order in the inputs.
  const [x, y] = lot.p;
  const node = rand(hash(seed, Math.floor(x / 124), Math.floor(y / 94)));
  const proximity = Math.min(1, dist(lot.p, districts[area][1]) / 295);
  const born = 0.36 * proximity + 0.37 * node() + 0.18 * r();
  return { ...lot, size, material, roof, tower, garden, born, aw: r(), paint: Math.floor(r() * 6) };
}
export const growth = (o, t) => 1 - (1 - clamp((t - o.born) / 0.086)) ** 3;
export function parcel(outer, inner, h) {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const ring of outer)
    for (const point of ring) {
      const [u, v] = plane(point);
      left = Math.min(left, u);
      right = Math.max(right, u);
      top = Math.min(top, v);
      bottom = Math.max(bottom, v);
    }
  const p = [(left + right) / 2, (top + bottom) / 2],
    w = right - left;
  const id = hash(Math.round(w * 10), Math.round(p[0] * 16), Math.round(p[1] * 16));
  return {
    type: "house",
    outer,
    inner,
    h,
    id,
    p,
    w,
    depth: p[1],
    district: district(p),
    bounds: [left, top - 93, right, bottom],
  };
}
const rectangle = (x, y, w, h) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
  [x, y],
];
export const blockSize = 112;
export function block(i, j, seed) {
  const r = rand(hash(seed, i, j)),
    x = i * blockSize,
    y = j * blockSize;
  const plots = [],
    trees = [],
    roads = [
      [
        [x, y],
        [x + blockSize, y],
      ],
      [
        [x, y],
        [x, y + blockSize],
      ],
    ];
  const park = r() < 0.12;
  if (!park) {
    const rows = 2 + Math.floor(2 * r()),
      cols = 3 + Math.floor(4 * r());
    const w = 96 / cols,
      d = 96 / rows;
    for (let a = 0; a < cols; a++)
      for (let b = 0; b < rows; b++) {
        const inset = 1 + r() * 3,
          X = x + 8 + a * w,
          Y = y + 8 + b * d;
        const inner = w > 22 && r() < 0.55 ? [rectangle(X + 9, Y + 9, w - 16, 9)] : [];
        plots.push(parcel([rectangle(X + inset, Y + 1, w - inset - 1, d - 3)], inner, 4 + r() * 18));
      }
  }
  for (let k = 0; k < (park ? 36 : 9); k++) trees.push([x + 6 + r() * 100, y + (park ? 6 + r() * 100 : 5)]);
  return { plots, trees, roads, park: park ? rectangle(x + 7, y + 7, 98, 98) : null };
}
export function treeAge(day, today) {
  return 3 + 12 * clamp((today - day) / 30);
}
export function dayAt(now = new Date()) {
  const { year, month, day } = cityTime(now);
  return Date.UTC(year, month - 1, day) / 86400000;
}
