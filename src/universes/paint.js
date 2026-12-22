import { plane as proj, cosine, sine } from "../core/projection.js";
import { equipment, roofLayout } from "../render/roofs.js";
import { dist, rand, hash, mix, growth, river, treeAge, dayAt, crypt, plaza } from "./model.js";
const [ink, slate, earth, pale, gold, sky, ivy, shade, cream] = [
  "#584a3e",
  "#908a82",
  "#bbab92",
  "#ecdfc6",
  "#fabe47",
  "#609fa1",
  "#8b9d69",
  "#403742",
  "#fff2cb",
];
const tiles = ["#bd7255", "#c29c7e", "#d2ba9a", "#b99a86", "#cab19b", "#9b9e93", "#bf8571", "#d8c7aa"];
export const cloth = [gold, "#c64230", sky, cream, "#b54c65", "#375f4c"];
export { line, spot, poly, fade };
function path(c, points, close = true) {
  c.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
  if (close) c.closePath();
}
function poly(c, p, fill, stroke, w = 0.22) {
  c.beginPath();
  path(c, p);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.lineWidth = w;
    c.strokeStyle = stroke;
    c.stroke();
  }
}
function line(c, p, color, w) {
  c.beginPath();
  path(c, p, false);
  c.lineWidth = w;
  c.strokeStyle = color;
  c.stroke();
}
function spot(c, x, y, rx, ry, fill) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}
function fade(c, opacity, draw) {
  c.save();
  c.globalAlpha *= opacity;
  draw();
  c.restore();
}
function roof(c, o, h, art, state, hits, quick) {
  const litUp = state.windows.has(o.id);
  const silhouette = new Path2D();
  const cover = new Path2D();
  hits.push({ kind: "house", o, h, cover, silhouette });
  const r = rand(o.id + 40),
    faces = [...o.outer, ...o.inner],
    lift = h * 0.79;
  const rings = faces.map((a) => a.map((p) => proj(p, h)));
  for (const ring of rings) path(cover, ring);
  const texture = art["facade" + o.material],
    lit = [];
  for (let n = 0; n < rings.length; n++) {
    const ring = rings[n],
      raw = faces[n];
    const positive =
      raw.reduce((s, p, i) => (i === 0 ? s : s + raw[i - 1][0] * p[1] - raw[i - 1][1] * p[0]), 0) > 0;
    const forward = positive !== n >= o.outer.length;
    for (let j = 1; j < ring.length; j++) {
      let a = ring[j - 1],
        b = ring[j];
      if (b[0] > a[0] !== forward || Math.abs(a[0] - b[0]) < 0.04) continue;
      if (a[0] > b[0]) [a, b] = [b, a];
      const w = dist(raw[j - 1], raw[j]);
      path(silhouette, [a, b, [b[0], b[1] + lift], [a[0], a[1] + lift]]);
      c.save();
      c.transform((b[0] - a[0]) / w, (b[1] - a[1]) / w, 0, 1, a[0], a[1]);
      c.fillStyle = earth;
      c.fillRect(0, 0, w, lift);
      if (state.id === "origen") {
        c.fillStyle = "#f1d69f";
        c.fillRect(0, 0, w, lift);
        c.fillStyle = ink;
        for (let x = 1; x < w - 1; x += 6) c.fillRect(x, lift - 1.9, 1.1, 1.9);
      } else if (w > 1.9 && (!quick || w > 5)) {
        const nx = quick ? 1 : Math.max(1, Math.round(w / 22)),
          ny = quick ? 1 : Math.max(1, Math.round(lift / 9.6));
        for (let i = 0; i < nx; i++)
          for (let k = 0; k < ny; k++)
            c.drawImage(texture, (i * w) / nx, (k * lift) / ny, w / nx + 0.04, lift / ny + 0.04);
      }
      if (o.tower && state.id !== "origen") {
        c.fillStyle = state.id === "futuro" ? "#223c5dbb" : "#6d939b99";
        c.fillRect(0, 0, w, lift);
        c.fillStyle = "#eee6da70";
        for (let y = 0; y < lift; y += 3.5) c.fillRect(0, y, w, 0.35);
      } else if (
        state.id !== "origen" &&
        (o.district === "santa" || o.district === "tlaquepaque" || o.district === "periferia")
      ) {
        c.fillStyle = o.district === "periferia" ? "#bc4b1a4c" : cloth[o.paint] + "75";
        c.fillRect(0, 0, w, lift);
      }
      if (b[1] < a[1])
        fade(c, 0.25, () => {
          c.fillStyle = shade;
          c.fillRect(0, 0, w, lift);
        });
      if (
        (state.id === "tianguis" || o.district === "americana" || o.district === "santa") &&
        w > 5 &&
        lift > 3 &&
        o.aw > 0.24
      ) {
        const end = lift - 2.3;
        for (let x = 0; x < w - 0.65; x += 0.82) {
          c.fillStyle = Math.round(x / 0.82) % 2 ? pale : cloth[o.paint];
          c.fillRect(x, end, 0.84, 1.01);
        }
      }
      if (state.night)
        fade(c, 0.49, () => {
          c.fillStyle = shade;
          c.fillRect(0, 0, w, lift);
        });
      if (!quick && (state.night || litUp) && w > 4)
        for (let k = 2.7; k < lift; k += 3.6)
          for (let x = 1.9; x < w - 1; x += 3)
            if (litUp || r() > 0.51) {
              lit.push([a[0] + (x * (b[0] - a[0])) / w, a[1] + (x * (b[1] - a[1])) / w + k]);
            }
      c.restore();
    }
  }
  c.save();
  c.beginPath();
  for (const ring of rings) path(c, ring);
  c.clip("evenodd");
  c.fillStyle = state.id === "futuro" ? "#5a6486" : state.id === "origen" ? "#c5764e" : tiles[o.roof];
  c.fill("evenodd");
  c.lineWidth = 1.8;
  c.strokeStyle = ink;
  c.stroke();
  c.lineWidth = 0.95;
  c.strokeStyle = pale;
  c.stroke();
  const mx = o.p[0],
    my = o.p[1] - lift;

  if (!quick && state.id !== "origen") {
    for (let i = 0; i < 35; i++) {
      c.fillStyle = i % 2 ? "#fff6c239" : "#573d3538";
      c.fillRect(mx + (r() - 0.5) * 43, my + (r() - 0.5) * 33, 0.78, 0.36);
    }
    const {
      fixtures,
      axis: [dx, dy],
    } = (o.layout ??= roofLayout(faces, o.size, o.id));
    for (const { point, type } of fixtures) {
      const [x, y] = proj(point, h);
      if (state.id === "jardin") {
        spot(c, x, y, 2.9, 1.85, ivy);
        spot(c, x - 1, y - 0.6, 1.45, 0.8, "#bccc6f");
        continue;
      }
      c.save();
      c.translate(x, y);
      equipment(c, type, dx * cosine + dy * sine, dx * sine - dy * cosine, o.id);
      c.restore();
      if (type === "tank") hits.push({ x, y: y - 1, kind: "tank", index: hits.length });
    }
    if (state.id === "ruinas" && o.aw > 0.15) {
      c.drawImage(art.laurel, mx - 6, my - 9, 12, 11);
      line(
        c,
        [
          [mx - 7, my],
          [mx, my - 1],
          [mx - 1, my + 1],
          [mx + 8, my + 4],
        ],
        ink,
        0.37,
      );
    }
  }
  c.restore();
  if (state.night || litUp)
    for (const p of lit)
      spot(
        c,
        p[0],
        p[1],
        0.55,
        0.85,
        state.id === "futuro" ? (o.paint % 2 ? "#62fdf7" : "#ff80dd") : "#fff4a4",
      );
  if (state.id === "futuro" || state.id === "luna")
    for (const ring of rings) line(c, ring, o.id % 2 ? "#a2ffff" : "#ff8ac9", 0.5);
  if (state.saved.roofs.includes(o.id)) {
    line(
      c,
      [
        [mx, my],
        [mx, my - 6],
      ],
      ink,
      0.35,
    );
    poly(
      c,
      [
        [mx, my - 6],
        [mx + 5, my - 5],
        [mx, my - 3],
      ],
      "#cf362f",
      cream,
    );
    for (let i = -2; i <= 2; i++) spot(c, mx + i * 1.5, my, 1.1, 1, ivy);
  }
}
function stall(c, o, lights) {
  const [x, y] = o.p;
  const col = cloth[o.color];
  spot(c, x + 0.4, y + 0.3, 2.6, 1, ink);
  c.fillStyle = ink;
  c.fillRect(x - 1.72, y - 2.2, 3.44, 2.25);
  c.fillStyle = col;
  c.fillRect(x - 1.9, y - 1, 3.8, 1.1);
  for (let k = 0; k < 5; k++) spot(c, x - 1.5 + k * 0.7, y - 1.12, 0.33, 0.25, k % 2 ? gold : "#ff633a");
  const corners = [
    [x - 2.5, y - 2.1],
    [x, y - 3.44],
    [x + 2.5, y - 2.1],
    [x, y - 0.78],
  ];
  poly(c, corners, col, shade, 0.2);
  poly(c, [corners[0], [x, y - 4.19], corners[1]], pale);
  poly(c, [corners[1], [x, y - 4.19], corners[2]], col);
  poly(c, [corners[2], [x, y - 4.19], corners[3]], cream);
  poly(c, [corners[3], [x, y - 4.19], corners[0]], col);
  lights.push([x, y - 0.76]);
}

function flags(c, a, b, lights) {
  const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 3 * Math.sin(Math.PI * t)];
  line(
    c,
    Array.from({ length: 17 }, (_, j) => at(j / 16)),
    ink,
    0.18,
  );
  for (let j = 1; j < 16; j++) {
    const [x, y] = at(j / 16);
    poly(
      c,
      [
        [x - 1.18, y],
        [x + 1.18, y],
        [x + 0.77, y + 1.95],
        [x, y + 1.55],
        [x - 0.77, y + 1.95],
      ],
      cloth[j % 6],
    );
    if (j % 4 === 0) lights.push([x, y]);
  }
}
// Follow the two open edges of Plaza de Armas. The original street
// continues behind the palace, where an overlay would cross the facade.
export const tramTrack = [
  [-460, -26],
  [-401, -24],
  ...Array.from({ length: 10 }, (_, i) => {
    const angle = (Math.PI * i) / 18;
    return [-400 + 20 * Math.sin(angle), -44 + 20 * Math.cos(angle)];
  }),
  [-377, -94],
].map((p) => proj(p));
export const boatTrack = Array.from({ length: 121 }, (_, i) => {
  const y = i * 15 - 900;
  return proj([river(y), y]);
});
const bridges = [-480, -320, -160, -18, 110, 255, 420, 650];
export function bridge(c, y) {
  const x = river(y),
    a = proj([x - 25, y]),
    b = proj([x + 25, y]);
  line(c, [a, b], shade, 7);
  line(c, [a, b], pale, 5.5);
  line(c, [a, b], earth, 3.6);
  for (const p of [a, b]) {
    line(c, [p, [p[0], p[1] - 4]], ink, 0.46);
    spot(c, p[0], p[1] - 4, 0.8, 0.8, cream);
  }
}
export function onBridge(p) {
  return bridges.some((y) => dist(p, proj([river(y), y])) < 5);
}
function canal(c, lights) {
  for (const [w, color] of [
    [30, ink],
    [28, pale],
    [22, "#506965"],
    [20, "#62aaaa"],
    [15, "#53a0a6"],
  ])
    line(c, boatTrack, color, w);
  const r = rand(190);
  for (let i = 0; i < boatTrack.length; i++) {
    const [x, y] = boatTrack[i];
    for (let j = 0; j < 8; j++)
      spot(c, x + (r() - 0.5) * 15, y + (r() - 0.5) * 9, r() * 1.9, 0.13, "#daf9dd8a");
    if (i % 5 === 1) lights.push([x + 11, y]);
    if (i % 13 === 0)
      for (let k = 0; k < 9; k++)
        line(
          c,
          [
            [x - 12 + k * 0.81, y],
            [x - 12 + k * 0.81, y + 4],
          ],
          k % 2 ? ink : "#aa7146",
          0.9,
        );
  }
  for (const y of bridges) bridge(c, y);
}
function tracks(c, high) {
  const track = tramTrack.map(([x, y]) => [x, y - (high ? 14 : 0)]);
  let offset = 0;
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1],
      b = track[i];
    const length = dist(a, b);
    while (offset < length) {
      const [x, y] = mix(a, b, offset / length);
      offset += 23;
      if (high)
        line(
          c,
          [
            [x, y],
            [x, y + 15],
          ],
          "#565c77",
          2.6,
        );
      else
        line(
          c,
          [
            [x + 2, y + 2],
            [x, y - 7],
          ],
          ink,
          0.44,
        );
    }
    offset -= length;
  }
  if (high) line(c, track, "#554966", 5);
  for (const dx of [-1, 1])
    line(
      c,
      track.map(([x, y]) => [x, y + dx * 0.86]),
      high ? "#7afcff" : ink,
      0.42,
    );
  if (!high)
    line(
      c,
      track.map(([x, y]) => [x, y - 7]),
      ink,
      0.22,
    );
}
function shadow(c, o) {
  for (const ring of o.outer)
    poly(
      c,
      ring.map((p) => {
        const [x, y] = proj(p);
        return [x + o.shadow * o.height, y + 0.28 * o.height];
      }),
      shade,
    );
}
// Sloped roofs with a shared ridge, adobe walls and a shaded arcade. This
// imagined settlement deliberately omits the modern landmarks and equipment.
function village(c, seed, t) {
  const rng = rand(seed),
    sites = [];
  for (const [x, y] of [
    [-420, 12],
    [-371, 11],
    [-330, 11],
    [-274, 15],
    [-228, 19],
    [-180, 21],
    [-455, -65],
    [-424, -66],
    [-359, -61],
    [-316, -60],
    [-274, -66],
  ]) {
    const s = rng();
    if (t < s * 0.63) continue;
    const w = 7 + s * 5,
      d = 6 + rng() * 3,
      h = (4.2 + rng() * 2) * Math.min(1, (t - s * 0.63) * 12);
    sites.push({ x, y, w, d, h, depth: proj([x, y])[1] });
  }
  sites.sort((a, b) => a.depth - b.depth);
  for (const { x, y, w, d, h } of sites) {
    const at = (u, v, z = 0) => proj([x + u, y + v], z);
    const a = at(-w, -d, h),
      b = at(w, -d, h),
      e = at(-w, d, h);
    const m = at(-w, 0, h + 3),
      n = at(w, 0, h + 3);
    poly(c, [at(-w, -d), at(w, -d), at(w + 6, d), at(-w + 5, d)], "#59371955");
    poly(c, [a, b, at(w, -d), at(-w, -d)], "#fae1ad", ink, 0.13);
    poly(c, [a, e, at(-w, d), at(-w, -d)], "#c89e76", ink, 0.13);
    poly(c, [a, m, e], "#edcc94");
    poly(c, [e, m, n, at(w, d, h)], "#99462c", ink, 0.22);
    poly(c, [m, n, at(w + 1, -d - 1, h), at(-w - 1, -d - 1, h)], "#b76039", ink, 0.21);
    for (let k = -w; k <= w; k += 0.85) line(c, [at(k, 0, h + 3), at(k, -d - 1, h)], "#f4b466", 0.21);
    for (const j of [-1, 0, 1]) {
      const left = j * 4,
        bottom = j ? 1.25 : 0;
      poly(
        c,
        [at(left - 1, -d, bottom), at(left + 1, -d, bottom), at(left + 1, -d, 3.1), at(left - 1, -d, 3.1)],
        ink,
      );
    }
  }
  const [x, y] = plaza;
  spot(c, x, y, 9, 4.5, "#867347");
  spot(c, x, y - 0.7, 8.8, 4.6, "#b99662");
  line(
    c,
    [
      [x, y],
      [x, y - 15],
    ],
    ink,
    1.12,
  );
  line(
    c,
    [
      [x - 4, y - 11],
      [x + 4, y - 11],
    ],
    ink,
    1.12,
  );
}
function marketSquare(objects, lights, t, seed) {
  const rng = rand(seed);
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 22; i++) {
      const skip = rng() > 0.87,
        at = 0.2 + rng() * 0.62,
        color = Math.floor(rng() * 6);
      if (skip || t < at) continue;
      const p = proj([-316 + 7 * i, 13 + 10 * row]);
      objects.push({ type: "stall", p, depth: p[1], color });
      if (i % 5 === 0) lights.push(p);
    }
  }
}
export function drawCity(c, view, layers, state, quick) {
  const { art, road, house, area, tree, place } = layers;
  const { id, seed, night, saved } = state,
    t = state.progress / 100;
  const today = dayAt();
  const { left, top, width, height } = view;
  const objects = [],
    hits = [],
    lights = [],
    routes = [];
  const wild = id === "ruinas",
    ancient = id === "origen",
    garden = id === "jardin",
    market = id === "tianguis";
  c.lineJoin = "round";
  c.lineCap = "round";
  c.fillStyle = ancient ? "#d5b77a" : wild ? "#84955c" : earth;
  c.fillRect(left, top, width, height);
  for (const o of area)
    poly(
      c,
      o.p,
      o.kind === "green" ? ivy : o.kind === "water" ? sky : ancient ? "#c9a76e" : pale,
      earth,
      0.45,
    );
  for (const border of [true, false])
    for (const o of road)
      line(
        c,
        o.p,
        border ? (ancient ? earth : cream) : ancient ? "#c59766" : o.walk ? pale : wild ? "#999979" : slate,
        o.w * 0.78 + (border ? 1.9 : 0),
      );
  function addTree(p, w, key, born = 0) {
    objects.push({ p, depth: p[1], w, key, type: "tree", born });
  }
  for (const o of house) {
    if (ancient && o.garden) continue;
    c.beginPath();
    for (const ring of [...o.outer, ...o.inner])
      path(
        c,
        ring.map((a) => proj(a)),
      );
    c.fillStyle = o.garden ? ivy : tiles[o.roof];
    c.fill("evenodd");
    c.strokeStyle = ancient ? earth : pale;
    c.lineWidth = 0.45;
    c.stroke();
    if (t <= o.born) continue;
    if (o.garden) {
      const r = rand(o.id ^ seed);
      for (let j = 0; j < 6; j++)
        addTree(
          [o.p[0] + r() * 16 - 8, o.p[1] + r() * 9 - 4],
          8 + r() * 6,
          r() < 0.27 ? "jacaranda" : "laurel",
          o.born,
        );
    } else {
      const g = growth(o, t);
      o.shadow = night ? 0.3 : (Math.floor(state.minutes / 30) * 30 - 780) / 550;
      o.height = Math.max(0.2, o.size * (o.district === "periferia" ? Math.ceil(3 * g) / 3 : g));
      objects.push(o);
    }
  }
  for (const o of road) {
    for (let j = 1; j < o.p.length; j++) {
      const a = o.p[j - 1],
        b = o.p[j],
        len = dist(a, b);
      if (len < 3) continue;

      if (len > 10 && len < 350) routes.push({ a, b, walk: o.walk, width: o.w });
      const step = market ? 7 : 11;
      if (!o.walk && !garden && !wild && id !== "jacarandas" && !market) continue;
      // Clip long lines in world space before placing street furniture.
      const from = Math.max(2, dist([left + width / 2, top + height / 2], a) - width - height);
      for (
        let k = Math.floor(from / step) * step + 3;
        k < len - 2 && k < from + 3 * (width + height);
        k += step
      ) {
        const p = mix(a, b, k / len);
        if (p[0] < left - 15 || p[0] > left + width + 15 || p[1] < top - 10 || p[1] > top + height + 18)
          continue;
        const rng = rand(hash(seed, p[0] * 100, p[1] * 100));
        const born = 0.08 + rng() * 0.8;
        if (t <= born) continue;
        if (market && (o.kind === "pedestrian" || (!o.walk && rng() < 0.22)) && rng() < 0.88) {
          objects.push({ p, depth: p[1], type: "stall", color: Math.floor(rng() * 6) });
        } else if (garden || wild || id === "jacarandas") {
          p[0] += (k % 2 ? 1 : -1) * (wild ? 1 : o.w * 0.48 + 1);
          addTree(
            p,
            8 + rng() * 5,
            id === "jacarandas" ? "jacaranda" : wild ? "laurel" : rng() < 0.5 ? "citrus" : "laurel",
            born,
          );
        }
      }
    }
  }
  if (id === "rio") canal(c, lights);
  if (id === "tranvia") tracks(c, false);
  if (ancient && t > 0.04) village(c, seed, t);
  if (market && dist([left + width / 2, top + height / 2], plaza) < width + height + 200) {
    marketSquare(objects, lights, t, seed);
    for (let i = 0; i < 4; i++) {
      const x = -317 + i * 35;
      routes.unshift({ a: proj([x, 9]), b: proj([x + 30, 47]), walk: true, width: 4 });
    }
  }
  objects.push(...tree.filter((o) => t > o.born), ...place);
  for (const memory of saved.items) {
    const { p, kind, day } = memory;
    if (kind === "tree") addTree(p, treeAge(day, today), "jacaranda", -1);
    else objects.push({ p, type: kind, depth: p[1], color: 1 });
  }
  if (saved.cafe && id !== "infinita") objects.push({ p: [-247, 186], depth: 186, type: "cafe", color: 4 });
  if (!quick)
    fade(c, 0.31, () => {
      for (const o of objects) if (o.type === "house") shadow(c, o);
    });
  objects.sort((a, b) => a.depth - b.depth);
  for (const o of objects) {
    if (o.type === "house") {
      roof(c, o, o.height, art, state, hits, quick);
      continue;
    }
    if (o.type === "place") {
      spot(c, o.x + o.w * 0.55, o.y + o.h * 0.82, o.w * 0.43, o.h * 0.16, "#362c2926");
      c.drawImage(art[o.key], o.x, o.y, o.w, o.h);
      hits.push({ kind: "place", ...o });
      lights.push([o.x + o.w * 0.5, o.y + o.h * 0.7, 21]);
      continue;
    }
    const [x, y] = o.p;
    if (o.type === "tree") {
      const w = o.w * growth(o, t),
        img = art[o.key],
        h = (w * img.height) / img.width;
      spot(c, x + w * 0.24, y, w * 0.51, w * 0.19, "#322a3242");
      c.drawImage(img, x - w / 2, y - h, w, h);
    } else if (o.type === "bike") {
      for (const dx of [-1.2, 1.2]) {
        spot(c, x + dx, y - 0.8, 0.86, 0.86, ink);
        spot(c, x + dx, y - 0.8, 0.58, 0.58, cream);
      }
      line(
        c,
        [
          [x - 1.2, y - 0.8],
          [x, y - 2],
          [x + 1.2, y - 0.8],
          [x - 1.2, y - 0.8],
        ],
        "#cc3120",
        0.32,
      );
    } else {
      stall(c, o, lights);
      if (o.type === "cafe") {
        c.fillStyle = ink;
        c.fillRect(x - 5, y - 7, 10, 3);
        c.fillStyle = cream;
        c.font = "bold 2px sans-serif";
        c.fillText("CAFÉ", x - 3, y - 4.8);
      }
    }
  }
  if (market && t > 0.45) {
    for (const x of [-310, -282, -254, -226, -198, -170]) {
      const a = proj([x, 10], 6),
        b = proj([x, 49], 6);
      for (const [u, v] of [a, b])
        line(
          c,
          [
            [u, v],
            [u, v + 5],
          ],
          ink,
          0.3,
        );
      flags(c, a, b, lights);
    }
    flags(c, [-307, 207], [-259, 184], lights);
  }
  if (id === "futuro") tracks(c, true);
  if (!ancient && id !== "infinita" && dist(crypt, [left + width / 2, top + height / 2]) < width + height) {
    const [x, y] = crypt;
    for (let j = 0; j < 12; j++) {
      const u = x + 6 * (j % 4) - 9,
        v = y + Math.floor(j / 4) * 4;
      line(
        c,
        [
          [u, v],
          [u, v - 3],
        ],
        pale,
        0.7,
      );
      line(
        c,
        [
          [u - 1, v - 2],
          [u + 1, v - 2],
        ],
        pale,
        0.7,
      );
    }
  }
  c.save();
  if (night) {
    c.globalCompositeOperation = "multiply";
    c.fillStyle = id === "luna" ? "#7462b8" : "#6575ae";
    c.fillRect(left, top, width, height);
    c.globalCompositeOperation = "lighter";
    for (const [x, y, w = 6] of lights) {
      const g = c.createRadialGradient(x, y, 0, x, y, w);
      g.addColorStop(0, id === "luna" ? "#80f6ffbf" : "#ffb647a3");
      g.addColorStop(1, "#ffba4100");
      spot(c, x, y, w, w, g);
      spot(c, x, y, 0.8, 0.8, cream);
    }
  } else if (state.minutes >= 1030 || state.minutes < 480) {
    c.fillStyle = "#ff8e3229";
    c.fillRect(left, top, width, height);
  }
  if (state.rain) {
    c.fillStyle = "#40547944";
    c.fillRect(left, top, width, height);
  }
  c.restore();
  return { hits, routes };
}
export function hitMap(c, hits, x, y, tolerance, onlyBuildings = false) {
  for (let i = hits.length - 1; i >= 0; i--) {
    const hit = hits[i];
    if (hit.kind === "tank" && !onlyBuildings && Math.hypot(hit.x - x, hit.y - y) < tolerance) return hit;
    if (hit.kind === "place" && x >= hit.x && y >= hit.y && x < hit.x + hit.w && y < hit.y + hit.h)
      return hit;
    if (hit.kind === "house") {
      const [l, t, r, b] = hit.o.bounds;
      if (
        x >= l &&
        x <= r &&
        y >= t &&
        y <= b &&
        (c.isPointInPath(hit.cover, x, y, "evenodd") || c.isPointInPath(hit.silhouette, x, y))
      )
        return hit;
    }
  }
}
