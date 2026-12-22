import { world, isEvent } from "../experiences/calendar.js";
import { onCycleRoute } from "../experiences/fiestas.js";
import { busLayer, clamp, length, lerp, plane, rise, tilt, viewport } from "../core/viewport.js";
import {
  centerDepth,
  highEnoughToSee,
  inRing,
  localGroups,
  metPictures,
  metro,
  outlineBounds,
  tileState,
  visibleBox,
} from "../tiles/metropolis.js";
import { trafficLevel } from "../render/crossings.js";
import { inUniversityBounds, publicStreetRuns, trafficPrecincts } from "../places/venues.js";
import { cameraPoint, max, min, polygon, segment } from "../render/geometry.js";
import { areaOnScreen } from "../render/architecture.js";
import { carIsInQueue, collectQueuedCars } from "./traffic.js";
import { pedestrianState } from "./pedestrians.js";
import { elapsed } from "./animation.js";
import { trackedCarriage } from "../core/navigation.js";

// In the painted Centro each depth texel gives the foreground silhouette's
// ground contact, in half projected metres below that texel. Compare that
// contact with the car's ground plane independently for each part of the body.
function drawCentroCar(v) {
  const z = viewport.camera.z,
    size = carModelScale(),
    [u, ground] = plane(v.p),
    centre = ground - v.lift * rise;
  const pad = 1 + 1 / z,
    half = 2.8 * size + pad,
    above = (2.8 * tilt + 2.1 * rise) * size + pad,
    below = 2.8 * tilt * size + pad;
  const left = Math.floor((u - half + 1620) * 1.5),
    top = Math.floor((centre - above + 980) * 1.5);
  const right = Math.ceil((u + half + 1620) * 1.5),
    bottom = Math.ceil((centre + below + 980) * 1.5);
  const step = z / 1.5,
    x0 = ((left - 0.5) / 1.5 - 1620 - viewport.camera.x) * z + viewport.width / 2,
    y0 = ((top - 0.5) / 1.5 - 980 - viewport.camera.y) * z + viewport.height / 2;
  const visible = new Path2D();
  let allClear = true,
    anyClear = false;
  // Each horizontal run is a strip of exposed bodywork. Edges between depth
  // samples are interpolated so that the foreground stays fixed to the map.
  for (let j = top; j <= bottom; j++) {
    const mapY = j / 1.5 - 980;
    const depth = ground + 1.15 + (mapY - centre) * 0.35 - mapY;
    const y = y0 + (j - top) * step;
    let run = left - 0.5,
      previous = 0,
      open = false;
    for (let i = left; i <= right; i++) {
      const d = centerDepth.at(i, j);
      if (d === undefined) return false;
      const delta = d ? clamp(depth - d * 0.5, -1, 1) : 1;
      if (delta > 0) {
        anyClear = true;
        if (!open) {
          run = i === left ? i - 0.5 : i - 1 - previous / (delta - previous);
          open = true;
        }
      } else {
        allClear = false;
        if (open) {
          const end = i - 1 + previous / (previous - delta);
          visible.rect(x0 + (run - left + 0.5) * step, y, (end - run) * step, step);
          open = false;
        }
      }
      previous = delta;
    }
    if (open) visible.rect(x0 + (run - left + 0.5) * step, y, (right + 0.5 - run) * step, step);
  }
  if (!anyClear) return false;
  if (allClear) {
    drawRoadCar(v);
    return true;
  }
  busLayer.save();
  busLayer.clip(visible);
  drawRoadCar(v);
  busLayer.restore();
  return true;
}
function drawRoadCar(v) {
  busLayer.save();
  busLayer.translate(0, -v.lift * rise * viewport.camera.z);
  drawCar(v.p, v.angle, v.seed, v.traffic?.level === 3);
  busLayer.restore();
}

// The outer map has building footprints rather than a painted depth image.
// Interpolate visibility along each lane instead of switching the whole car
// at the first point that intersects a facade. Cache samples until geometry changes.
function roadCarVisibility(track, d, lateral) {
  let lane = track.visibilityLanes?.get(lateral);
  if (!lane || lane.revision !== tileState.roadGeometryRevision) {
    lane = {
      revision: tileState.roadGeometryRevision,
      samples: new Map(),
    };
    (track.visibilityLanes ??= new Map()).set(lateral, lane);
  }
  const step = 2.5,
    pos = d / step,
    i = Math.floor(pos),
    t = pos - i;
  function sample(index) {
    const key = clamp(index, 0, Math.ceil(track.total / step));
    if (lane.samples.has(key)) return lane.samples.get(key);
    const { p, angle } = streetPoint(track, Math.min(key * step, track.total));
    p[0] += Math.sin(angle) * lateral;
    p[1] -= Math.cos(angle) * lateral;
    const grade = trafficLevel(p, angle);
    const visible = Number(highEnoughToSee(p, 1.8 + Math.max(0, grade)));
    lane.samples.set(key, visible);
    return visible;
  }
  const a = sample(i - 1),
    b = sample(i),
    c = sample(i + 1),
    e = sample(i + 2);
  return lerp((a + 2 * b + c) / 4, (b + 2 * c + e) / 4, t);
}
let carriageRoutes;
let streetMotionCache;
function prepareStreetPath(pts, seed) {
  const distances = [0];
  for (let i = 1; i < pts.length; i++) distances.push(distances[i - 1] + length(pts[i - 1], pts[i]));
  return {
    pts,
    distances,
    total: distances.at(-1),
    seed,
    extent: outlineBounds(pts.map((p) => plane(p))),
  };
}
function streetPoint(track, meters) {
  const ds = track.distances;
  let lo = 1,
    hi = ds.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (ds[m] < meters) lo = m + 1;
    else hi = m;
  }
  const a = track.pts[lo - 1],
    b = track.pts[lo],
    t = clamp((meters - ds[lo - 1]) / (ds[lo] - ds[lo - 1] || 1), 0, 1);
  return {
    p: [lerp(a[0], b[0], t), lerp(a[1], b[1], t)],
    angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
  };
}
// Bounds are in the oblique map plane. Include height, sprite overhang and hit margins.
function pathInView(track, overhang = 28) {
  const [l, t, r, b] = track.extent;
  const margin = overhang + 24 / viewport.camera.z,
    halfW = viewport.width / (2 * viewport.camera.z) + margin,
    halfH = viewport.height / (2 * viewport.camera.z) + margin;
  return (
    l <= viewport.camera.x + halfW &&
    r >= viewport.camera.x - halfW &&
    t <= viewport.camera.y + halfH &&
    b >= viewport.camera.y - halfH
  );
}
function fetchCarsForView() {
  tileState.visibleCars = [];
  if (viewport.camera.z < 0.31 || !pedestrianState.carsVisible) return;
  const [l, b, r, t] = visibleBox(585);
  for (let i = Math.floor(l / 512); i <= Math.floor(r / 512); i++)
    for (let j = Math.floor(b / 512); j <= Math.floor(t / 512); j++) {
      const key = i + "_" + j,
        src = metro.cars?.[key] || localGroups.get(i, j)?.cars;
      if (!src) continue;
      let paths = streetMotionCache.get(key);
      if (!paths) {
        paths = src.flatMap((pts, n) =>
          publicStreetRuns(pts).map((run) =>
            prepareStreetPath(run, Math.abs(i * 371 + j * 687 + n * 331 + 53)),
          ),
        );
        streetMotionCache.set(key, paths);
      }
      for (const path of paths) if (pathInView(path)) tileState.visibleCars.push(path);
    }
}
const motorPaint = [
  ["#eeece3", "#d6d4c8", "#a5a599"],
  ["#517d94", "#426476", "#374e5d"],
  ["#a54e3c", "#934936", "#713c31"],
  ["#d3aa58", "#b88f48", "#95723c"],
  ["#626764", "#505955", "#404743"],
  ["#89a89d", "#708c80", "#566e67"],
  ["#cbcfcf", "#a4acad", "#79878a"],
  ["#f0ede5", "#d9d6ce", "#a09e97"],
  ["#344954", "#2c3c43", "#28363d"],
];
function makeStreetVehicle(pos, angle, size) {
  const co = Math.cos(angle) * size,
    si = Math.sin(angle) * size;
  const point = (a, b) => [pos[0] + a * co - b * si, pos[1] + a * si + b * co];
  const project = (a, b, h = 0) => cameraPoint(point(a, b), h * size);
  function surface(vertices, color, stroke) {
    polygon(
      busLayer,
      vertices.map((v) => project(...v)),
      color,
      stroke,
      Math.max(0.32, 0.15 * viewport.camera.z * size),
    );
  }
  function rim(a, b, h, u, v, w, color, thick = 0.17) {
    segment(
      busLayer,
      project(a, b, h),
      project(u, v, w),
      color,
      Math.max(0.45, thick * size * viewport.camera.z),
    );
  }
  function wheel(a, b, R, spoked = false) {
    const h = R + 0.1,
      center = project(a, b, h),
      pts = [];
    for (let j = 0; j < 16; j++) {
      const t = (j * Math.PI) / 8;
      pts.push(project(a + R * Math.cos(t), b, h + R * Math.sin(t)));
    }
    polygon(
      busLayer,
      pts,
      spoked ? "#b99c6580" : "#343635",
      spoked ? "#554633" : "#262d2c",
      Math.max(0.5, 0.14 * size * viewport.camera.z),
    );
    if (spoked) {
      for (let j = 0; j < 8; j++)
        segment(busLayer, center, pts[j * 2], "#ead09b", Math.max(0.46, 0.09 * size * viewport.camera.z));
    }
    const [cx, cy] = center;
    busLayer.beginPath();
    busLayer.arc(cx, cy, Math.max(0.52, R * 0.28 * size * viewport.camera.z), 0, 2 * Math.PI);
    busLayer.fillStyle = spoked ? "#e3ae5f" : "#b8b8af";
    busLayer.fill();
  }
  return {
    point,
    project,
    surface,
    rim,
    wheel,
    near: plane(point(0, 1))[1] > plane(point(0, -1))[1] ? 1 : -1,
  };
}
function carModelScale() {
  return clamp(2.6 / viewport.camera.z, 1.48, 2.85);
}
function drawCar(p, angle, seed, braking = false) {
  const z = viewport.camera.z,
    s = carModelScale(),
    { surface, rim, wheel, near } = makeStreetVehicle(p, angle, s);
  const mix = Math.imul(seed ^ (seed >>> 7), 0x9e3779b1) >>> 0;
  const paint = motorPaint[(mix >>> 9) % motorPaint.length],
    n = near;
  if (z < 0.95) {
    surface(
      [
        [-2.2, -0.91, 0.4],
        [2.2, -0.91, 0.4],
        [2.2, 0.91, 0.4],
        [-2.2, 0.91, 0.4],
      ],
      paint[2],
    );
    surface(
      [
        [-2.2, -0.85, 0.9],
        [2.2, -0.85, 0.9],
        [2.2, 0.85, 0.9],
        [-2.2, 0.85, 0.9],
      ],
      paint[0],
    );
    surface(
      [
        [-1.35, -0.71, 1.35],
        [0.74, -0.71, 1.35],
        [0.74, 0.71, 1.35],
        [-1.35, 0.71, 1.35],
      ],
      "#637a7d",
    );
    return;
  }
  surface(
    [
      [-2.4, -0.92, 0],
      [2.48, -0.92, 0],
      [2.48, 1.04, 0],
      [-2.4, 1.04, 0],
    ],
    "#3c3c326b",
  );
  surface(
    [
      [-2.18, -0.91, 0.38],
      [2.16, -0.91, 0.38],
      [2.16, 0.91, 0.38],
      [-2.18, 0.91, 0.38],
    ],
    paint[2],
  );
  surface(
    [
      [-2.15, 0.89 * n, 0.33],
      [2.18, 0.89 * n, 0.34],
      [2.12, 0.91 * n, 0.87],
      [-2.11, 0.91 * n, 0.96],
    ],
    paint[1],
  );
  surface(
    [
      [-2.13, -0.9, 0.93],
      [2.09, -0.9, 0.86],
      [2.09, 0.9, 0.86],
      [-2.13, 0.9, 0.93],
    ],
    paint[0],
  );
  const shell = mix % 11;
  if (shell === 0 || shell === 1) {
    // Delivery van: taller cargo box, narrow front window and a pale roof seam.
    surface(
      [
        [-2.06, 0.86 * n, 0.94],
        [0.82, 0.86 * n, 0.94],
        [0.68, 0.83 * n, 1.93],
        [-1.99, 0.83 * n, 1.93],
      ],
      paint[1],
    );
    surface(
      [
        [-1.99, -0.83, 1.93],
        [0.68, -0.83, 1.93],
        [0.68, 0.83, 1.93],
        [-1.99, 0.83, 1.93],
      ],
      paint[0],
    );
    surface(
      [
        [0.68, -0.83, 1.93],
        [1.53, -0.8, 0.95],
        [1.53, 0.8, 0.95],
        [0.68, 0.83, 1.93],
      ],
      "#6b8589",
    );
    surface(
      [
        [0.04, 0.85 * n, 1.75],
        [0.59, 0.85 * n, 1.75],
        [1.22, 0.83 * n, 1.08],
        [0.04, 0.86 * n, 1.08],
      ],
      "#48656b",
    );
    rim(-1.85, n * 0.62, 1.96, 0.48, n * 0.62, 1.96, "#f6edda99", 0.08);
  } else if (shell === 2) {
    // Open pickup bed sits behind the short cab.
    surface(
      [
        [-1.99, -0.7, 0.99],
        [-0.3, -0.7, 0.99],
        [-0.3, 0.7, 0.99],
        [-1.99, 0.7, 0.99],
      ],
      "#525b56",
    );
    surface(
      [
        [-0.28, 0.87 * n, 0.94],
        [1.28, 0.84 * n, 0.94],
        [0.71, 0.74 * n, 1.69],
        [-0.23, 0.74 * n, 1.69],
      ],
      "#47646a",
    );
    surface(
      [
        [-0.23, -0.74, 1.69],
        [0.71, -0.74, 1.69],
        [0.71, 0.74, 1.69],
        [-0.23, 0.74, 1.69],
      ],
      paint[0],
    );
    surface(
      [
        [0.71, -0.74, 1.69],
        [1.32, -0.8, 0.95],
        [1.32, 0.8, 0.95],
        [0.71, 0.74, 1.69],
      ],
      "#81999a",
    );
  } else {
    surface(
      [
        [-1.57, -0.83, 0.96],
        [-0.97, -0.73, 1.54],
        [0.54, -0.7, 1.53],
        [1.32, -0.83, 0.95],
        [1.32, 0.83, 0.95],
        [0.54, 0.7, 1.53],
        [-0.97, 0.73, 1.54],
        [-1.57, 0.83, 0.96],
      ],
      paint[1],
    );
    surface(
      [
        [-1.48, 0.835 * n, 0.98],
        [-0.93, 0.735 * n, 1.49],
        [0.48, 0.715 * n, 1.47],
        [1.2, 0.835 * n, 0.97],
      ],
      "#455c60",
    );
    surface(
      [
        [-0.94, -0.73, 1.54],
        [0.51, -0.7, 1.52],
        [0.51, 0.7, 1.52],
        [-0.94, 0.73, 1.54],
      ],
      paint[0],
    );
    surface(
      [
        [0.54, -0.7, 1.51],
        [1.31, -0.82, 0.97],
        [1.31, 0.82, 0.97],
        [0.54, 0.7, 1.51],
      ],
      "#849fa0",
    );
    rim(-0.33, n * 0.75, 1.49, -0.34, n * 0.83, 0.98, paint[1], 0.09);
  }
  for (const a of [-1.37, 1.35]) wheel(a, n * 0.92, 0.4);
  rim(2.15, -0.83, 0.77, 2.15, -0.5, 0.78, "#f5daa2");
  rim(2.15, 0.5, 0.78, 2.15, 0.83, 0.77, "#f5daa2");
  rim(-2.14, n * 0.9, 0.73, -1.9, n * 0.9, 0.72, braking ? "#fc5038" : "#b8563f", braking ? 0.28 : 0.17);
}
function drawCalandria(p, angle, seed) {
  const dir = plane([Math.cos(angle), Math.sin(angle)]),
    z = viewport.camera.z;
  const sprite = metPictures[dir[1] > 0 ? "calandria-frente" : "calandria-espalda"];
  if (!sprite?.naturalWidth) return;
  const [x, y] = cameraPoint(p),
    w = clamp(18 / z, 7.6, 13) * z,
    h = (w * sprite.height) / sprite.width;
  busLayer.save();
  busLayer.translate(x, y);
  busLayer.scale(dir[0] >= 0 ? 1 : -1, 1);
  busLayer.beginPath();
  busLayer.ellipse(0.08 * w, 0.5, w * 0.46, w * 0.15, 0, 0, Math.PI * 2);
  busLayer.fillStyle = "#4a3e2f48";
  busLayer.fill();
  busLayer.drawImage(sprite, -w * 0.5, -h + w * 0.14, w, h);
  busLayer.restore();
}
export function carriageDistance(tr, i, j) {
  const n = i === 0 ? 5 : 2;
  return (elapsed * 2.65 + (j / n + 0.007) * tr.total) % tr.total;
}
function animateStreets() {
  tileState.movingHits = [];
  const z = viewport.camera.z;
  if (z < 0.31) return;
  const toDraw = [];
  function add(track, d, kind, seed, alpha, tracked = false, traffic = null, lateral = 0) {
    const { p, angle } = streetPoint(track, d);
    p[0] += Math.sin(angle) * lateral;
    p[1] -= Math.cos(angle) * lateral;
    if (alpha < 0.01 || !areaOnScreen(p, 24 + 24 / z)) return;
    const car = kind === "car",
      lift = car ? trafficLevel(p, angle) : 0;
    if (car && isEvent("via") && onCycleRoute(p)) return;
    if (lift < 0 || (car && !traffic && carIsInQueue(p, angle))) return;
    if (
      traffic &&
      lateral &&
      trafficPrecincts.some((s) => inUniversityBounds(p, s.bounds) && inRing(...p, s.ring))
    )
      return;
    const [x, y] = cameraPoint(p, 1.5 + lift);
    if (x < -16 || x > viewport.width + 16 || y < -16 || y > viewport.height + 20) return;
    const painted = car && centerDepth && p[0] > min[0] && p[0] < max[0] && p[1] > min[1] && p[1] < max[1];
    if (car && !painted) alpha *= roadCarVisibility(track, d, lateral);
    if (alpha < 0.01 || (!car && !highEnoughToSee(p, 3.6))) return;
    toDraw.push({
      kind,
      seed,
      p,
      angle,
      x,
      y,
      alpha,
      tracked,
      traffic,
      lift,
      painted,
    });
  }
  if (pedestrianState.carsVisible)
    for (const tr of tileState.visibleCars) {
      if ((isEvent("madrugada") || world.minutes < 300) && tr.seed % 5) continue;
      const d = (elapsed * (5.2 + (tr.seed % 7) * 0.8) + ((tr.seed * 0.61803399) % 1) * tr.total) % tr.total;
      add(tr, d, "car", tr.seed, clamp(Math.min(d, tr.total - d) / 12, 0, 1));
    }
  if (pedestrianState.carsVisible && !isEvent("madrugada") && world.minutes >= 300) collectQueuedCars(add);
  for (const [i, tr] of carriageRoutes.entries()) {
    const n = i === 0 ? 5 : 2;
    for (let j = 0; j < n; j++)
      add(
        tr,
        carriageDistance(tr, i, j),
        "calandria",
        i + j,
        1,
        trackedCarriage?.i === i && trackedCarriage?.j === j,
      );
  }
  toDraw.sort((a, b) => a.y - b.y);
  for (const v of toDraw) {
    busLayer.globalAlpha = v.alpha;
    if (v.tracked) {
      const [x, y] = cameraPoint(v.p);
      busLayer.beginPath();
      busLayer.ellipse(x, y, 8.6 * z, 4.7 * z, 0, 0, Math.PI * 2);
      busLayer.strokeStyle = "#fff2c1";
      busLayer.lineWidth = 2.3;
      busLayer.stroke();
      busLayer.strokeStyle = "#986f35";
      busLayer.lineWidth = 0.9;
      busLayer.stroke();
    }
    if (v.kind === "car") {
      if (v.painted) {
        if (!drawCentroCar(v)) continue;
      } else drawRoadCar(v);
    } else drawCalandria(v.p, v.angle, v.seed);
    tileState.movingHits.push(v);
  }
  busLayer.globalAlpha = 1;
}

// The overview and this intermediate pyramid are downsampled from the same city render.

export function initRoadState() {
  carriageRoutes = metro.carriages.map((pts, i) => prepareStreetPath(pts, i + 3));
  streetMotionCache = new Map();
}

export { animateStreets, carriageRoutes, fetchCarsForView, pathInView, prepareStreetPath, streetPoint };
