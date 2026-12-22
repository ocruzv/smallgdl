import { cosine, sine, tilt, rise, inRing } from "../core/projection.js";

// Measure in ground metres. A test at the centre alone misses narrow notches and atria.
function clearance(x, y, rings) {
  let inside = false,
    nearest = Infinity;
  for (const ring of rings) {
    if (inRing(x, y, ring)) inside = !inside;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [u, v] = ring[j],
        a = ring[i][0] - u,
        b = ring[i][1] - v;
      const t = Math.min(1, Math.max(0, ((x - u) * a + (y - v) * b) / (a * a + b * b || 1)));
      nearest = Math.min(nearest, (x - u - t * a) ** 2 + (y - v - t * b) ** 2);
    }
  }
  return inside ? Math.sqrt(nearest) : 0;
}

export function roofAxis(ring) {
  let longest = 0,
    axis = [1, 0];
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i][0] - ring[j][0],
      b = ring[i][1] - ring[j][1],
      d = Math.hypot(a, b);
    if (d > longest) {
      axis = [a / d, b / d];
      longest = d;
    }
  }
  return axis;
}

const radii = { room: 3.6, skylight: 2.8, vent: 1.5, tank: 1.05 };
function fixtureType(n, space, tall, seed) {
  if (n === 0 && space > 4.5 && (tall || seed % 3 === 0)) return "room";
  if (space > 3.5 && (seed + n) % 4 === 0) return "skylight";
  return tall || (seed + n) % 3 === 1 ? "vent" : "tank";
}

// Stable in world space across zoom, tile edges and the offline/online renderers.
export function roofLayout(rings, height, seed) {
  const fixtures = [];
  const axis = roofAxis(rings[0]);
  if (height < 3.3) return { fixtures, axis };
  const tall = height >= 19;
  const candidates = [];
  let west = Infinity,
    south = Infinity,
    east = -Infinity,
    north = -Infinity;
  for (const [x, y] of rings[0]) {
    west = Math.min(west, x);
    south = Math.min(south, y);
    east = Math.max(east, x);
    north = Math.max(north, y);
  }
  const area = (east - west) * (north - south);
  if (area < 19 || (area < 135 && !tall && seed % 3 === 1)) return { fixtures, axis };
  const count = tall ? 4 + (seed % 3) : area > 850 ? 3 + (seed % 2) : area > 280 ? 2 : 1;
  const attempts = count * 6 + 5;
  for (let i = 0; i < attempts; i++) {
    const x = west + (east - west) * ((i * 0.754878 + seed * 0.13 + 0.39) % 1);
    const y = south + (north - south) * ((i * 0.56984 + seed * 0.17 + 0.62) % 1);
    const space = clearance(x, y, rings);
    if (space > 1.8) candidates.push({ point: [x, y], space });
  }
  // Prefer sites with clearance but don't centre every fixture on a large roof.
  candidates.sort((a, b) => Math.min(b.space, 5.2) - Math.min(a.space, 5.2));
  for (const { point, space } of candidates) {
    const n = fixtures.length;
    const type = fixtureType(n, space, tall, seed);
    const radius = radii[type];
    if (
      space < radius + 0.45 ||
      fixtures.some((f) => Math.hypot(f.point[0] - point[0], f.point[1] - point[1]) < f.radius + radius + 2)
    )
      continue;
    fixtures.push({ type, point, radius });
    if (fixtures.length === count) break;
  }
  fixtures.sort((a, b) => (a.point[0] - b.point[0]) * sine - (a.point[1] - b.point[1]) * cosine);
  return { fixtures, axis };
}

// Small repeatable swatches, shared by all buildings. The orthophoto shows through
// the mineral finish. Joints, tile courses and grain stay aligned with the parcel.
const finishes = ["#c7987c", "#b8846d", "#b4afa4", "#dfc9af", "#ae624f", "#dfd5c2", "#ada799", "#c9a787"];
const swatches = new Map();
function finish(ctx, seed) {
  const key = seed % finishes.length;
  if (swatches.has(key)) return swatches.get(key);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d");
  c.fillStyle = finishes[key];
  c.fillRect(0, 0, 128, 128);
  let state = key + 1;
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const pitch = key === 4 ? 8 : 32;
  for (let y = 0; y < 128; y += pitch) {
    for (let x = 0; x < 128; x += 32) {
      c.fillStyle = random() > 0.5 ? "#fff1c916" : "#5c433d15";
      c.fillRect(x, y, 32, pitch);
      c.fillStyle = "#5b493c45";
      c.fillRect(x, y, 32, 1);
      c.fillRect(x, y, 1, pitch);
      c.fillStyle = "#fff4d94f";
      c.fillRect(x, y + 1, 32, 1);
    }
  }
  for (let i = 0; i < 5700; i++) {
    c.fillStyle = random() > 0.5 ? "#fff5d638" : "#42372d2e";
    c.fillRect(Math.floor(random() * 128), Math.floor(random() * 128), i % 4 === 0 ? 2 : 1, 1);
  }
  const pattern = ctx.createPattern(canvas, "repeat");
  swatches.set(key, pattern);
  return pattern;
}

export function equipment(ctx, type, ax, ay, seed) {
  const point = (x, y, h) => [ax * x + ay * y, (ay * x - ax * y) * tilt - h * rise];
  const face = (points, colour, edge) => {
    ctx.beginPath();
    for (const p of points) ctx.lineTo(...p);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
    if (edge) {
      ctx.lineWidth = 0.14;
      ctx.strokeStyle = edge;
      ctx.stroke();
    }
  };
  const ellipse = (x, y, w, h, colour) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  if (type === "tank") {
    ellipse(0.9, 0.35, 1.35, 0.69, "#352d2b73");
    ellipse(0, 0, 0.82, 0.5, "#49453e");
    ctx.fillStyle = "#3e4141";
    ctx.fillRect(-0.82, -1.13, 1.64, 1.13);
    ctx.fillStyle = "#706c5e";
    ctx.fillRect(-0.67, -1.2, 0.42, 1.34);
    ellipse(0, -1.13, 0.82, 0.49, "#979182");
    ellipse(0, -1.3, 0.46, 0.28, "#434340");
    return;
  }
  const room = type === "room",
    vent = type === "vent";
  const [w, d, h] = room
    ? [2.2 + (seed % 3) * 0.32, 1.55 + (seed % 4) * 0.19, 2.65]
    : vent
      ? [1.02, 0.81, 0.96]
      : [2.15, 1.3, 0.65];
  const rectangle = (z) => [point(-w, -d, z), point(w, -d, z), point(w, d, z), point(-w, d, z)];
  const low = rectangle(0),
    high = rectangle(h);
  face(
    low.map(([x, y]) => [x + h * 0.88, y + h * 0.38]),
    "#342d2c70",
  );
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    if (low[j][0] < low[i][0]) continue;
    const lit = low[j][1] > low[i][1];
    face([low[i], low[j], high[j], high[i]], lit ? "#b69674" : "#74665a", "#66564899");
    if (room) {
      const at = (t, z) => [
        low[i][0] + (low[j][0] - low[i][0]) * t,
        low[i][1] + (low[j][1] - low[i][1]) * t - z * rise,
      ];
      face([at(0.2, 0), at(0.44, 0), at(0.44, 2.04), at(0.2, 2.04)], "#575554", "#dfc79d");
    }
  }
  face(high, room ? ["#d6c6ad", "#c5856b", "#a8aba4"][seed % 3] : vent ? "#bbb8a8" : "#73868a", "#f4e6c9");
  if (room && seed % 2 === 0) {
    ellipse(0, -h * rise, 0.75, 0.48, "#665348");
    ellipse(0, -h * rise - 0.45, 0.67, 0.41, "#959485");
    ellipse(0, -h * rise - 0.56, 0.35, 0.21, "#3d4344");
  }
  if (vent) ellipse(0, -h * rise, 0.6, 0.38, "#545650");
  if (type === "skylight") {
    ctx.beginPath();
    for (let i = -1; i <= 1; i++) {
      ctx.moveTo(...point((i * w) / 2, -d, h));
      ctx.lineTo(...point((i * w) / 2, d, h));
    }
    ctx.strokeStyle = "#d6ddcf";
    ctx.lineWidth = 0.16;
    ctx.stroke();
  }
}

export function addRoofRelief(ctx, model, project, z, projected) {
  const fade = Math.min(1, (z - 1.65) / 0.5);
  if (fade <= 0) return;
  const {
    fixtures,
    axis: [dx, dy],
  } = (model.roofLayout ??= roofLayout(model.rings ?? [...model.outer, ...model.inner], model.h, model.seed));
  const ax = dx * cosine + dy * sine,
    ay = dx * sine - dy * cosine;
  const [x, y] = projected[0][0];
  const roof = new Path2D();
  for (const ring of projected) {
    roof.moveTo(...ring[0]);
    for (let i = 1; i < ring.length; i++) roof.lineTo(...ring[i]);
    roof.closePath();
  }
  ctx.save();
  ctx.clip(roof, "evenodd");
  const pattern = finish(ctx, model.seed);
  const k = z / 6;
  pattern.setTransform(new DOMMatrix([ax * k, ay * tilt * k, ay * k, -ax * tilt * k, x, y]));
  const opacity = ctx.globalAlpha * fade;
  ctx.globalAlpha = 0.69 * opacity;
  ctx.fillStyle = pattern;
  ctx.fill(roof, "evenodd");
  ctx.globalAlpha = opacity;
  ctx.lineJoin = "round";
  for (const [offset, width, colour] of [
    [0.88, 1.16, "#41363455"],
    [0.42, 0.65, "#47382e80"],
    [0, 0.86, "#f5e3c4"],
  ]) {
    ctx.save();
    ctx.translate(offset * z, offset * 0.5 * z);
    ctx.strokeStyle = colour;
    ctx.lineWidth = width * z;
    ctx.stroke(roof);
    ctx.restore();
  }
  for (const { point, type } of fixtures) {
    ctx.save();
    ctx.translate(...project(point, model.h));
    ctx.scale(z, z);
    equipment(ctx, type, ax, ay, model.seed);
    ctx.restore();
  }
  ctx.restore();
}
