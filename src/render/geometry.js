import {
  busLayer,
  clamp,
  cosine,
  length,
  lerp,
  plane,
  rise,
  scene,
  sine,
  tilt,
  viewport,
} from "../core/viewport.js";
import { terrainOffset } from "../terrain/surface.js";
import { places } from "../places/catalog.js";

const cameraPoint = ([x, y], z = 0) => {
  const [u, v] = plane([x, y], z);
  return [
    (u - viewport.camera.x) * viewport.camera.z + viewport.width / 2,
    (v - viewport.camera.y - terrainOffset(u, v + z * rise)) * viewport.camera.z + viewport.height / 2,
  ];
};
function path(ctx, points, closed = false) {
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  if (closed) ctx.closePath();
}
function polygon(ctx, points, fill, stroke, lineWidth = 0.65) {
  ctx.beginPath();
  path(ctx, points, true);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}
function segment(ctx, a, b, color, lineWidth) {
  ctx.beginPath();
  ctx.moveTo(...a);
  ctx.lineTo(...b);
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = color;
  ctx.stroke();
}
function groundTransform(ctx) {
  const k = viewport.dpr * viewport.camera.z;
  ctx.setTransform(
    k * cosine,
    k * sine * tilt,
    k * sine,
    -k * cosine * tilt,
    (viewport.dpr * viewport.width) / 2 - k * viewport.camera.x,
    (viewport.dpr * viewport.height) / 2 - k * viewport.camera.y,
  );
}
function screenTransform(ctx) {
  const scale = ctx === busLayer ? viewport.actorDpr : viewport.dpr;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}
const bbox = (points) => [
  Math.min(...points.map((p) => p[0])),
  Math.min(...points.map((p) => p[1])),
  Math.max(...points.map((p) => p[0])),
  Math.max(...points.map((p) => p[1])),
];
let models;
let landmarkModels;
let min;
let max;
let land;
function clipToLand(ctx) {
  ctx.beginPath();
  path(
    ctx,
    land.map((p) => cameraPoint(p)),
    true,
  );
  ctx.clip();
}
function prism(ctx, rings, holes, base, top, colors, windows = false, key = 0, project = cameraPoint) {
  const scale = viewport.camera.z;
  const detailed = project !== cameraPoint;
  for (const ring of [...rings, ...holes]) {
    const low = ring.map((p) => project(p, base));
    const high = ring.map((p) => project(p, top));
    const clockwise =
      ring.reduce((a, p, i) => {
        const q = ring[(i + 1) % ring.length];
        return a + p[0] * q[1] - q[0] * p[1];
      }, 0) > 0;
    const interior = holes.includes(ring);
    for (let i = 0; i < ring.length - 1; i++) {
      const dx = high[i + 1][0] - high[i][0];
      if (Math.abs(dx) < 0.32 || dx > 0 !== (clockwise !== interior)) continue;
      const dy = high[i + 1][1] - high[i][1];
      const front = dy / dx > 0;
      const [a, b] = [high[i], high[i + 1]];
      polygon(
        ctx,
        [a, b, low[i + 1], low[i]],
        colors[front ? 1 : 2],
        detailed ? "#674d3c84" : "#776b5424",
        detailed ? 0.93 : 0.59,
      );
      const edgeLength = length(a, b);
      const visibleHeight = low[i][1] - high[i][1];
      if (windows && scale > 0.43 && edgeLength > 10 && visibleHeight > 5.4 && (i + key) % 5 !== 0) {
        const floors = clamp(Math.floor((top - base) / 4), 1, 4);
        const count = clamp(Math.floor(edgeLength / Math.max(4, 7.4 * scale)), 1, 18);
        const w = clamp(scale * (detailed ? 2.1 : 1.55), 0.8, 3.5);
        for (let k = 0; k < count; k++) {
          const t = (k + 1) / (count + 1);
          const x = lerp(a[0], b[0], t),
            y = lerp(a[1], b[1], t);
          for (let f = 0; f < floors; f++) {
            const wy = y + ((f + 1) / (floors + 1)) * visibleHeight;
            ctx.fillStyle = detailed ? "#604838bd" : front ? "#7e644e70" : "#70564570";
            ctx.fillRect(x - w / 2, wy, w, clamp(scale * 2.35, 1.15, 3.5));
          }
        }
      }
    }
  }
  ctx.beginPath();
  for (const ring of [...rings, ...holes])
    path(
      ctx,
      ring.map((p) => project(p, top)),
      true,
    );
  ctx.fillStyle = colors[0];
  ctx.fill("evenodd");
  ctx.strokeStyle = detailed ? "#684c36a6" : "#78694d30";
  ctx.lineWidth = detailed ? 0.93 : 0.64;
  ctx.stroke();
}

export function initGeometryState() {
  models = scene.buildings.map(([outer, inner, h, seed, kind]) => {
    const axisBounds = bbox(
      (kind === "cathedral"
        ? outer.flat().concat(scene.cathedralParts.flatMap((part) => part.outline))
        : outer.flat()
      ).map((p) => plane(p)),
    );
    const [x0, y0, x1, y1] = axisBounds;
    return {
      outer,
      inner,
      h: places[kind]?.base ?? h,
      seed,
      kind,
      axisBounds,
      depth: (y0 + y1) / 2,
    };
  });
  landmarkModels = new Map(models.filter((m) => m.kind).map((m) => [m.kind, m]));
  [min, max] = scene.bounds;
  land = [
    [min[0], min[1]],
    [max[0], min[1]],
    [max[0], max[1]],
    [min[0], max[1]],
  ];
}

export {
  bbox,
  cameraPoint,
  clipToLand,
  groundTransform,
  landmarkModels,
  max,
  min,
  path,
  polygon,
  prism,
  screenTransform,
  segment,
};
