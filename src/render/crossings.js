import { world } from "../experiences/calendar.js";
import { plazaDeck } from "../places/plaza-tapatia.js";
import { clamp, length, lerp, plane, scene, viewport } from "../core/viewport.js";
import { inRing, outlineBounds, visibleBox } from "../tiles/metropolis.js";
import { cameraPoint, polygon, screenTransform, segment } from "./geometry.js";
import { areaOnScreen } from "./architecture.js";
import { overlapsView } from "../places/civic.js";

let gradeWays;
let gradeEnds;
let gradeBuckets;
let railKinds;
let walkKinds;
const endKey = (g, p) =>
  [g.k, railKinds.has(g.kind) ? "rail" : walkKinds.has(g.kind) ? "foot" : "road", p[0], p[1]].join(":");
function deckLevel(g, d) {
  const h = railKinds.has(g.kind) ? 8 : walkKinds.has(g.kind) ? 5.1 : 5.7;
  const ramp = Math.min(30, g.total * 0.24);
  return (
    (h + Math.max(0, g.layer - 1) * 3) * Math.min(1, g.start ? d / ramp : 1, g.end ? (g.total - d) / ramp : 1)
  );
}
function trafficLevel(p, angle) {
  const nearby = gradeBuckets.get(Math.floor(p[0] / 128) + "," + Math.floor(p[1] / 128)) || [];
  let height = 0,
    covered = false;
  for (const g of nearby) {
    const road = !railKinds.has(g.kind) && !walkKinds.has(g.kind);
    for (let i = 1; i < g.p.length; i++) {
      const a = g.p[i - 1],
        b = g.p[i],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        len = g.steps[i] - g.steps[i - 1];
      if (len < 0.1) continue;
      const t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (len * len), 0, 1);
      if (Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t) > g.w / 2 + 0.75) continue;
      const parallel = Math.abs((dx * Math.cos(angle) + dy * Math.sin(angle)) / len) > 0.83,
        d = g.steps[i - 1] + t * len;
      if (g.k === "t") {
        if (road && parallel && (!g.start || d > 2) && (!g.end || g.total - d > 2)) return -1;
      } else if (road && parallel) {
        height = Math.max(height, deckLevel(g, d));
      } else if (!parallel && deckLevel(g, d) > 2) {
        covered = true;
      }
    }
  }
  return covered && !height ? -1 : height;
}
function gradeStrip(g, a, b, offset, width, z0, z1, fill) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    len = Math.hypot(dx, dy);
  if (len < 0.05) return;
  const nx = -dy / len,
    ny = dx / len;
  function side(p, d, z) {
    return cameraPoint([p[0] + nx * d, p[1] + ny * d], z);
  }
  const u = offset - width / 2,
    v = offset + width / 2;
  polygon(viewport.city, [side(a, u, z0), side(b, u, z1), side(b, v, z1), side(a, v, z0)], fill);
}
function drawPortal(g, p, q) {
  const dx = q[0] - p[0],
    dy = q[1] - p[1],
    len = Math.hypot(dx, dy);
  if (!len) return;
  const inside = [p[0] + (dx / len) * 3, p[1] + (dy / len) * 3],
    outside = [p[0] - (dx / len) * 8, p[1] - (dy / len) * 8];
  gradeStrip(g, outside, p, 0, g.w + 0.9, 0, 0, "#999386");
  gradeStrip(g, p, inside, 0, g.w, 0, 0, "#373e3e");
  for (const n of [-1, 1]) gradeStrip(g, outside, inside, n * g.w * 0.5, 0.8, 0.1, 1.2, "#d1c7ad");
  gradeStrip(g, p, inside, 0, g.w + 1.3, 1.4, 1.4, "#afaa96");
}
function drawGradeWay(g) {
  if (g.k === "t") {
    if (g.start) drawPortal(g, g.p[0], g.p[1]);
    if (g.end) drawPortal(g, g.p.at(-1), g.p.at(-2));
    return;
  }
  const rail = railKinds.has(g.kind),
    walk = walkKinds.has(g.kind);
  if (viewport.camera.z > 0.7) {
    const spacing = walk ? 22 : 36;
    for (let d = spacing * 0.5; d < g.total; d += spacing) {
      const i = g.steps.findIndex((v) => v >= d),
        a = g.p[i - 1],
        b = g.p[i],
        span = g.steps[i] - g.steps[i - 1];
      const h = deckLevel(g, d);
      if (h < 2 || span < 0.1) continue;
      const t = (d - g.steps[i - 1]) / span,
        p = [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
      const nx = -(b[1] - a[1]) / span,
        ny = (b[0] - a[0]) / span,
        base = cameraPoint(p);
      for (const side of [-1, 1]) {
        const end = cameraPoint([p[0] + nx * g.w * 0.3 * side, p[1] + ny * g.w * 0.3 * side], h - 0.7);
        segment(viewport.city, base, end, "#847e6c", Math.max(0.65, viewport.camera.z * 1.25));
        segment(viewport.city, base, end, "#b3aa92", Math.max(0.4, viewport.camera.z * 0.55));
      }
    }
  }
  for (let i = 1; i < g.p.length; i++) {
    const a = g.p[i - 1],
      b = g.p[i],
      start = g.steps[i - 1],
      len = g.steps[i] - start;
    if (len < 0.05) continue;
    const samples = Math.ceil(len / 24);
    for (let j = 0; j < samples; j++) {
      const t = j / samples,
        u = (j + 1) / samples;
      const at = (f) => [lerp(a[0], b[0], f), lerp(a[1], b[1], f)];
      const p = at(t),
        q = at(u),
        h = deckLevel(g, start + t * len),
        v = deckLevel(g, start + u * len);
      gradeStrip(g, p, q, 0.8, g.w + 1.8, 0, 0, "#49463842");
      gradeStrip(g, p, q, 0, g.w + 1.1, h - 0.8, v - 0.8, "#827b6b");
      gradeStrip(g, p, q, 0, g.w, h, v, walk ? "#cabd9f" : rail ? "#948779" : "#7d8180");
      for (const n of [-1, 1]) gradeStrip(g, p, q, n * (g.w / 2 - 0.22), 0.48, h + 0.55, v + 0.55, "#d5cbb5");
      if (rail) {
        for (const n of [-1, 1]) gradeStrip(g, p, q, n * 0.72, 0.18, h + 0.12, v + 0.12, "#525551");
      } else if (!walk && g.w > 6 && viewport.camera.z > 0.85) {
        gradeStrip(g, p, at(t + (u - t) * 0.48), 0, 0.17, h + 0.06, lerp(h, v, 0.48) + 0.06, "#e3d9b7");
      }
    }
  }
}
const matuteCentre = [-5296.7, -1325.0];
let matuteModel;
function matuteTowers() {
  if (!areaOnScreen(matuteCentre, 115)) return;
  const z = viewport.camera.z;
  viewport.city.save();
  viewport.city.translate(
    viewport.width / 2 - viewport.camera.x * z,
    viewport.height / 2 - viewport.camera.y * z,
  );
  viewport.city.scale(z, z);
  for (const part of matuteModel) {
    if (part.fill) {
      viewport.city.fillStyle = part.fill;
      viewport.city.fill(part.shape);
      continue;
    }
    if (part.close && z < 2.5) continue;
    const shape =
      z < 0.85 && part.distant ? part.distant : z < 1.85 && part.medium ? part.medium : part.shape;
    const lit = part.cable && world.event?.id === "puente";
    viewport.city.strokeStyle = lit
      ? ["#ff6b55", "#56ffff", "#da86ff", "#ffe076"][world.event.option]
      : part.color;
    if (lit) {
      viewport.city.shadowBlur = 6;
      viewport.city.shadowColor = viewport.city.strokeStyle;
    }
    viewport.city.lineWidth = Math.max(part.width, part.min / z);
    if (lit) viewport.city.lineWidth = Math.max(0.55, 1 / z);
    viewport.city.stroke(shape);
    if (lit) viewport.city.shadowBlur = 0;
  }
  viewport.city.restore();
}
function drawGrades() {
  if (viewport.camera.z < 0.3 || viewport.fastTransit) return;
  const box = visibleBox(38),
    zoom = viewport.camera.z;
  const features = gradeWays.filter(
    (g) => !g.paintedDeck && !g.underPlaza && overlapsView(g.bounds, box) && (zoom > 0.78 || g.w >= 7),
  );
  viewport.city.save();
  screenTransform(viewport.city);
  viewport.city.lineJoin = "round";
  viewport.city.lineCap = "round";
  for (const g of features) drawGradeWay(g);
  viewport.city.restore();
}

// Campus artwork is registered in the same oblique metre grid as the city tiles.

export function initCrossingState() {
  gradeWays = scene.crossings;
  gradeEnds = new Map();
  gradeBuckets = new Map();
  railKinds = new Set(["rail", "light_rail", "subway"]);
  walkKinds = new Set(["pedestrian", "footway", "path", "cycleway"]);
  for (const g of gradeWays) {
    for (const p of [g.p[0], g.p.at(-1)]) {
      const key = endKey(g, p);
      gradeEnds.set(key, 1 + (gradeEnds.get(key) || 0));
    }
    g.underPlaza = g.k === "t" && g.kind === "service" && g.p.every(([x, y]) => inRing(x, y, plazaDeck));
    g.bounds = outlineBounds(g.p);
    const [l, b, r, t] = g.bounds;
    for (let i = Math.floor((l - 15) / 128); i <= Math.floor((r + 15) / 128); i++) {
      for (let j = Math.floor((b - 15) / 128); j <= Math.floor((t + 15) / 128); j++) {
        const key = i + "," + j;
        if (!gradeBuckets.has(key)) gradeBuckets.set(key, []);
        gradeBuckets.get(key).push(g);
      }
    }
  }
  for (const g of gradeWays) {
    g.start = gradeEnds.get(endKey(g, g.p[0])) === 1;
    g.end = gradeEnds.get(endKey(g, g.p.at(-1))) === 1;
    let dist = 0;
    g.steps = g.p.map((p, i) => {
      if (i) dist += length(p, g.p[i - 1]);
      return dist;
    });
    g.total = dist;
  }
  matuteModel = (() => {
    const along = [Math.cos(-0.519), Math.sin(-0.519)];
    function project([u, v, h]) {
      return plane(
        [matuteCentre[0] + along[0] * u - along[1] * v, matuteCentre[1] + along[1] * u + along[0] * v],
        h,
      );
    }
    function path(points, closed = false) {
      const line = new Path2D();
      points.forEach((p, i) => {
        const [x, y] = project(p);
        if (i) line.lineTo(x, y);
        else line.moveTo(x, y);
      });
      if (closed) line.closePath();
      return line;
    }
    function appendLine(lines, a, b) {
      const [x, y] = project(a),
        [xx, yy] = project(b);
      lines.moveTo(x, y);
      lines.lineTo(xx, yy);
    }
    const parts = [];
    const face = (points, color) =>
      parts.push({
        shape: path(points, true),
        fill: color,
      });
    const wire = (p, q, color, width, min) =>
      parts.push({
        shape: path([p, q]),
        color,
        width,
        min,
      });
    function beam(side, bank) {
      // Section of one blade. Its tubular fold broadens towards the upper cable sockets.
      const foot = side * 35.2 - 2.2,
        tip = foot + side * 14.3;
      const low = [foot, bank * 21.0, 0.3],
        high = [tip, 0, 40];
      const at = (t, offsetU, offsetV, zBias = 0) => [
        low[0] + (high[0] - low[0]) * t + offsetU,
        low[1] + (high[1] - low[1]) * t + offsetV,
        low[2] + (high[2] - low[2]) * t + zBias,
      ];
      const section = (t, halfWidth, halfDepth) => {
        const v = bank * halfDepth,
          d = side * halfWidth;
        return [at(t, d, v), at(t, -d * 0.68, v), at(t, -d, 0), at(t, -d * 0.62, -v), at(t, d * 0.82, -v)];
      };
      // Concrete plinths are independent of the suspended road deck.
      const shoe = (z, w, d) => [
        [foot - w, bank * 21 - d, z],
        [foot + w, bank * 21 - d, z],
        [foot + w, bank * 21 + d, z],
        [foot - w, bank * 21 + d, z],
      ];
      const bottom = shoe(0.05, 2.75, 1.75),
        top = shoe(1.0, 2.4, 1.42);
      face([bottom[0], bottom[1], top[1], top[0]], "#9d9d90");
      face([bottom[1], bottom[2], top[2], top[1]], "#b3b1a0");
      face(top, "#d7d4c6");
      const rings = [section(0.018, 1.8, 0.72), section(0.67, 2.16, 0.9), section(1, 1.35, 0.56)];
      // Sort the faces back to front using their horizontal ground depth.
      const faces = [];
      for (let j = 0; j < rings.length - 1; j++) {
        for (let i = 0; i < 5; i++) {
          const n = (i + 1) % 5,
            quad = [rings[j][i], rings[j][n], rings[j + 1][n], rings[j + 1][i]];
          const a = quad[0],
            b = quad[1],
            c = quad[3];
          // Outward normal relative to the blade axis; local afternoon light comes from the west.
          let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
          let ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
          nx *= side * bank;
          ny *= side * bank;
          const inv = 1 / (Math.hypot(nx, ny) || 1),
            light = (-nx * 0.71 + ny * 0.46) * inv;
          const palette = ["#939fa0", "#aeb8b7", "#c8cfca", "#e0e2d9", "#f3f1e5"];
          const clr = palette[Math.min(4, Math.max(0, Math.round(2 + light * 2.4)))];
          const groundDepth = quad.reduce((sum, [u, v]) => sum + project([u, v, 0])[1], 0) / 4;
          faces.push({
            quad,
            clr,
            groundDepth,
          });
        }
      }
      faces.sort((a, b) => a.groundDepth - b.groundDepth).forEach(({ quad, clr }) => face(quad, clr));
      face(rings.at(-1), "#e9e9dc");
      wire(at(0.03, side * 1.62, -bank * 0.7), at(0.985, side * 1.25, -bank * 0.52), "#e0e5de", 0.15, 0.22);
      return at;
    }
    function stays(side, bank) {
      const foot = side * 35.2 - 2.2,
        tip = foot + side * 14.3;
      const full = new Path2D(),
        medium = new Path2D(),
        distant = new Path2D(),
        sockets = new Path2D();
      for (const direction of [-1, 1]) {
        for (let i = 0; i < 12; i++) {
          const f = i / 11,
            t = 0.62 + 0.32 * f;
          const socket = [
            foot + (tip - foot) * t + direction * 1.46,
            bank * (21 * (1 - t) - 0.12),
            0.3 + 39.7 * t,
          ];
          const anchorU =
            direction === side ? foot + direction * (3.0 + 40.5 * f) : foot + direction * (2.7 + 31 * f);
          const attachment = [anchorU, bank * 13.56, 5.6];
          appendLine(full, socket, attachment);
          if (i % 2 === 0 || i === 11) appendLine(medium, socket, attachment);
          if (i % 4 === 0 || i === 11) appendLine(distant, socket, attachment);
          appendLine(sockets, [anchorU, bank * 13.56, 5.05], [anchorU, bank * 13.56, 6.02]);
        }
      }
      parts.push({
        cable: true,
        shape: full,
        medium,
        distant,
        width: 0.21,
        min: 0.43,
        color: bank > 0 ? "#e1e5dd" : "#f3f3e4",
      });
      parts.push({
        shape: sockets,
        color: "#dddccf",
        width: 0.52,
        min: 0.55,
        close: true,
      });
    }
    function torpedo(bank) {
      // The cylindrical edge beam carries the cable anchorages, just below each parapet.
      const a = [-82.5, bank * 13.6, 4.94],
        b = [82.5, bank * 13.6, 4.94];
      wire(a, b, "#818e90", 0.94, 0.57);
      wire([a[0], a[1], 5.22], [b[0], b[1], 5.22], "#d5dad3", 0.46, 0.38);
    }
    // The two decks join in the suspended span. Its narrow median covers the gap
    // between the two existing carriageways, leaving their outer lane marks visible.
    const halfGap = 3.38;
    face(
      [
        [-82.5, -halfGap, 5.7],
        [82.5, -halfGap, 5.7],
        [82.5, halfGap, 5.7],
        [-82.5, halfGap, 5.7],
      ],
      "#7d8180",
    );
    wire([-82.5, 0, 5.79], [82.5, 0, 5.79], "#aaa998", 0.66, 0.5);
    wire([-82.5, 0.18, 6.1], [82.5, 0.18, 6.1], "#d9d7c4", 0.31, 0.32);
    torpedo(1);
    for (const side of [-1, 1]) {
      stays(side, 1);
      beam(side, 1);
      beam(side, -1);
      stays(side, -1);
    }
    torpedo(-1);
    return parts;
  })();
}

export { drawGrades, matuteCentre, matuteTowers, trafficLevel };
