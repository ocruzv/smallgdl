import { metPictures, metroOrigin, regionRadius } from "../tiles/metropolis.js";
import { busLayer, clamp, length, plane, viewport, zoomMax } from "../core/viewport.js";
import { cameraPoint, max, min, polygon, segment } from "../render/geometry.js";
import { boxPrism, byFrame, modelsByStop } from "../places/civic.js";
import { transitGroups, transitPosition, transitState, transitTracks } from "./transit.js";
import { publishedFrame } from "../render/frame.js";
import { elapsed } from "./animation.js";
import { streetPoint } from "./road-vehicles.js";
import { areaOnScreen } from "../render/architecture.js";
import { paintWalker, pedestrianState } from "./pedestrians.js";
import { closePanel, enterCity, stopTour } from "../ui/explorer.js";
import { glide, showTip, updateSelection } from "../core/navigation.js";

const platformState = {
  boardingFocus: undefined,
  boardingRun: undefined,
  passengerActors: undefined,
  exchangeHits: undefined,
};

function materialFace(ctx, a, b, d, box, alpha, repeat = 1) {
  const tex = metPictures["material-anden"];
  if (!tex?.naturalWidth || viewport.camera.z < 1.05) return;
  const x = b[0] - a[0],
    y = b[1] - a[1],
    u = d[0] - a[0],
    v = d[1] - a[1];
  if (Math.abs(x * v - y * u) < 2) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.transform(x / repeat, y / repeat, u, v, a[0], a[1]);
  for (let n = 0; n < repeat; n++) ctx.drawImage(tex, ...box, n, 0, 1, 1);
  ctx.restore();
}
function platformDetails(o, at, pl, w, half) {
  const l = o.l,
    z = viewport.camera.z;
  if (z < 1.05) return;
  materialFace(
    viewport.city,
    at(-half, -w, pl),
    at(half, -w, pl),
    at(-half, w, pl),
    [2, 258, 379, 250],
    0.76,
    Math.max(1, Math.round(l / 9)),
  );
  for (const side of [-1, 1]) {
    const y = side * (w - 0.28);
    segment(
      viewport.city,
      at(-half + 0.35, y, pl + 0.03),
      at(half - 0.35, y, pl + 0.03),
      "#c5ac5e",
      Math.max(0.5, z * 0.22),
    );
  }
  if (z < 2) return;
  for (let x = -half + 5; x < half - 2; x += 15) {
    const batten = ["#596b68", "#7d928a", "#ab9c7b"];
    boxPrism(o.f, x - 0.8, -0.2, x + 0.8, 0.23, pl + 0.37, pl + 0.56, batten);
    boxPrism(o.f, x - 0.82, 0.15, x + 0.82, 0.24, pl + 0.51, pl + 1.01, batten);
  }
}
let roofMasks;
function canopySections(o) {
  const end = (o.l / 2) * (o.k === "shelter" ? 0.99 : 0.95);
  if (o !== platformState.boardingFocus || viewport.camera.z < 2.1) return [[-end, end]];
  const gap = Math.min(13, end * 0.75);
  return [
    [-end, -gap],
    [gap, end],
  ];
}
function maskCanopy(p, o) {
  if (!o || !transitState.showStops) return;
  const f = o.f,
    dx = p[0] - o.p[0],
    dy = p[1] - o.p[1],
    side = -dx * Math.sin(o.a) + dy * Math.cos(o.a);
  const near = plane(byFrame(f, 0, 1))[1] > plane(o.p)[1] ? 1 : -1;
  if (near * side > o.w * 0.5) return;
  const w = (o.w / 2) * (o.k === "shelter" ? 1.2 : 0.96),
    top = o.k === "shelter" ? 3.1 : 4.6,
    h = top + Math.min(1.35, o.w * 0.15);
  const previous = roofMasks.get(o);
  if (previous?.frame === publishedFrame) {
    for (const path of previous.paths) busLayer.clip(path, "evenodd");
    return;
  }
  const paths = [];
  for (const [a, b] of canopySections(o)) {
    const roof = [
      ...[
        [a, -w, top],
        [a, 0, h],
        [a, w, top],
        [b, -w, top],
        [b, 0, h],
        [b, w, top],
        [a, near * w, top - 0.46],
        [b, near * w, top - 0.46],
      ].map(([u, v, z]) => cameraPoint(byFrame(f, u, v), z)),
    ].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const cross = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const half = (arr) => {
      const s = [];
      for (const v of arr) {
        while (s.length > 1 && cross(s.at(-2), s.at(-1), v) <= 0) s.pop();
        s.push(v);
      }
      return s.slice(0, -1);
    };
    const hull = [...half(roof), ...half(roof.reverse())];
    const clip = new Path2D();
    clip.rect(-2, -2, viewport.width + 4, viewport.height + 4);
    hull.forEach(([x, y], i) => (i ? clip.lineTo(x, y) : clip.moveTo(x, y)));
    clip.closePath();
    paths.push(clip);
    busLayer.clip(clip, "evenodd");
  }
  roofMasks.set(o, {
    frame: publishedFrame,
    paths,
  });
}
let callsAtStops;

let atPlatform = 0;
const stopClock = (t, slot) => (elapsed + t.phase + (slot * t.duration) / t.count) % t.duration;
function dockStops() {
  for (const t of transitTracks.filter((t) => !t.rail)) {
    const times = t.table.map((r) => [...r]),
      landings = [];
    for (let i = 0; i < times.length; i++) {
      const [original, arrival, departure, sid] = times[i];
      const models = (modelsByStop.get(sid) || []).filter(
        (o) => o.g === t.group && ["shelter", "brt"].includes(o.k),
      );
      let choice = null;
      for (const o of models) {
        for (let n = 1; n < t.pts.length; n++) {
          if (t.distances[n] < original - 105 || t.distances[n - 1] > original + 105) continue;
          const a = t.pts[n - 1],
            b = t.pts[n],
            dx = b[0] - a[0],
            dy = b[1] - a[1],
            len = Math.hypot(dx, dy);
          if (len < 0.5) continue;
          const k = clamp(((o.p[0] - a[0]) * dx + (o.p[1] - a[1]) * dy) / (len * len), 0, 1),
            m = t.distances[n - 1] + len * k;
          if (Math.abs(m - original) > 105) continue;
          const lat = (-(o.p[0] - a[0]) * dy + (o.p[1] - a[1]) * dx) / len;
          const score =
            Math.hypot(o.p[0] - a[0] - dx * k, o.p[1] - a[1] - dy * k) +
            Math.abs(m - original) * 0.12 +
            (1 - Math.abs(Math.cos(Math.atan2(dy, dx) - o.a))) * 8;
          if (!choice || score < choice.score)
            choice = {
              o,
              m,
              lat,
              score,
            };
        }
      }
      const lower = i ? times[i - 1][0] + 1 : 0,
        upper = i + 1 < times.length ? t.table[i + 1][0] - 1 : t.total;
      const m =
        choice && Math.abs(choice.lat) < 29 && upper >= lower ? clamp(choice.m, lower, upper) : original;
      times[i][0] = m;
      if (departure === arrival && i < times.length - 1) {
        const available = times[i + 1][1] - arrival;
        times[i][2] += Math.min(14, Math.max(0, Math.floor(available * 0.28)));
      }
      const anchor = streetPoint(t, m),
        normal = [-Math.sin(anchor.angle), Math.cos(anchor.angle)];
      const median = t.group !== "MA" || choice?.o.k === "brt";
      const side = choice && Math.abs(choice.lat) > 1.25 ? Math.sign(choice.lat) : median ? 1 : -1;
      const lateral = choice ? clamp(choice.lat - side * ((choice.o.w || 4) / 2 + 1.69), -15, 15) : 0;
      const p = [anchor.p[0] + normal[0] * lateral, anchor.p[1] + normal[1] * lateral];
      landings.push({
        p,
        base: anchor.p,
        angle: anchor.angle,
        side,
        lateral,
        sid,
        model: choice?.o,
        seed: (i + 3) * 271 + (t.d + 1) * 149 + t.id.charCodeAt(4),
      });
    }
    t.table = times;
    t.landings = landings;
  }
}
function poseAtStop(v) {
  const t = v.t;
  if (!t.landings) return null;
  const i = v.row,
    j = (i + 1) % t.table.length,
    r = t.table[i],
    q = t.table[j],
    dt = v.clock - r[1],
    before = (q[1] - v.clock + t.duration) % t.duration;
  if (r[2] > r[1] && dt <= r[2] - r[1] + 16)
    return {
      i,
      dt,
      dwell: r[2] - r[1],
      d: t.landings[i],
    };
  if (before <= 24 && q[2] > q[1])
    return {
      i: j,
      dt: -before,
      dwell: q[2] - q[1],
      d: t.landings[j],
    };
  return null;
}
function alignBus(v) {
  if (v.t.rail) return;
  v.event = poseAtStop(v);
  const e = v.event;
  if (!e) return;
  const strength = clamp(1 - Math.abs(v.m - v.t.table[e.i][0]) / 26, 0, 1);
  v.p = [
    v.p[0] - Math.sin(v.angle) * e.d.lateral * strength,
    v.p[1] + Math.cos(v.angle) * e.d.lateral * strength,
  ];
  v.doors = e.dt >= 0 && e.dt < e.dwell ? clamp(Math.min(e.dt, e.dwell - e.dt) / 1.0, 0, 1) : 0;
}
function busDimensions(t) {
  return t.group === "MA" ? [12, 2.62, 3.35] : [18.1, 2.72, 3.43];
}
function localToMap(d, x, y) {
  const a = d.angle,
    c = Math.cos(a),
    s = Math.sin(a);
  return [d.p[0] + c * x - s * y, d.p[1] + s * x + c * y];
}
function collectExchange(v) {
  const e = v.event;
  if (!e || v.kind === "u" || !e.d.model || !areaOnScreen(e.d.p, 44)) return;
  const { d, dt, dwell } = e;
  if (!transitState.networkWide && length(d.p, metroOrigin) > regionRadius) return;
  const [l, w] = busDimensions(v.t),
    side = d.side,
    seed = d.seed + v.slot * 223;
  const board = 2 + (seed % 4),
    leave = 1 + ((seed >> 1) % 3),
    front = l * 0.33,
    back = -l * 0.34;
  const exitTime = Math.max(2, (dwell - 2) * 0.42),
    inTime = Math.max(2, dwell - exitTime - 1.3);
  const fade = (t) => clamp(t, 0, 1);
  function put(type, j, x, y, walk, angle, opacity) {
    if (opacity < 0.025) return;
    const p = localToMap(d, x, y),
      [sx, sy] = cameraPoint(p);
    if (sx < -9 || sy < -8 || sx > viewport.width + 9 || sy > viewport.height + 9) return;
    const h = seed + j * 79 + (type === "baja" ? 121 : 0);
    platformState.passengerActors.push({
      type,
      p,
      angle,
      seed: h,
      walk,
      opacity,
      front: plane(p)[1] >= plane(v.p)[1],
      vehicle: v,
      screen: [sx, sy],
    });
  }
  for (let j = 0; j < leave; j++) {
    const start = 1 + (j * exitTime) / (leave + 1),
      u = (dt - start) / Math.min(3.1, exitTime * 0.8);
    if (u < 0) continue;
    const out = Math.min(u, 1),
      away = Math.max(0, dt - start - 3);
    const x = back - out * 0.4 - away * 0.98,
      y = side * (w / 2 + 0.12 + out * 1.62 + Math.min(away, 2.2) * 0.27);
    put(
      "baja",
      j,
      x,
      y,
      Math.sin((dt - start) * 6.5 + j),
      d.angle + (away > 0 ? Math.PI : (side * Math.PI) / 2),
      fade(u * 4) * fade((dwell + 15 - dt) / 5),
    );
  }
  for (let j = 0; j < board; j++) {
    const start = exitTime + 0.7 + (j * inTime) / (board + 1),
      u = clamp((dt - start) / (inTime / (board + 1) + 0.6), 0, 1);
    if (u >= 1) continue;
    const shift = clamp(((dt - exitTime - 0.4) / Math.max(1, inTime)) * board, 0, j);
    const approach = Math.max(0, -dt - 6 - j * 1.3);
    const x = front - (1 - u) * ((j - shift) * 1.12 + 0.35 + approach * 0.63),
      y = side * (w / 2 + 0.1 + (1 - u) * (1.72 + (j % 2) * 0.15 + Math.min(2, approach * 0.19)));
    const moving = u > 0 || approach > 0 || (shift > 0 && shift < j);
    put(
      "sube",
      j,
      x,
      y,
      moving ? Math.sin(dt * 6.9 + j) : Math.sin(elapsed * 0.45 + j) * 0.08,
      d.angle - side * Math.PI * 0.49,
      (1 - fade((u - 0.72) / 0.28)) * fade((dt + 24) / 4),
    );
  }
  platformState.exchangeHits.push({
    v,
    e,
    board,
    leave,
  });
}
function drawPassengers(front) {
  for (const a of platformState.passengerActors) {
    if (a.front !== front) continue;
    busLayer.save();
    maskCanopy(a.p, a.vehicle.event?.d.model);
    busLayer.globalAlpha = a.opacity;
    paintWalker(a.p, a.angle, a.seed, a.walk, false);
    busLayer.restore();
  }
}
function busBody(v) {
  busLayer.save();
  maskCanopy(v.p, v.event?.d.model);
  const { t, p, angle } = v,
    [L, W, H] = busDimensions(t),
    cs = transitGroups[t.group].color,
    z = viewport.camera.z;
  const f = {
      p,
      angle,
    },
    pt = (x, y, h = 0) => cameraPoint(localToMap(f, x, y), h),
    near = plane(localToMap(f, 0, 1))[1] > plane(p)[1] ? 1 : -1;
  const sidePaint = t.group === "MC" ? "#258f95" : t.group === "MP" ? "#775b8f" : "#5083a0";
  const shape = (vs, c) =>
    polygon(
      busLayer,
      vs.map((v) => pt(...v)),
      c,
    );
  const line = (a, b, c, s) => segment(busLayer, pt(...a), pt(...b), c, Math.max(0.38, s * z));
  const leading = plane(localToMap(f, 1, 0))[1] > plane(p)[1] ? 1 : -1,
    side = (W / 2) * near;
  const shell = (x0, x1) => {
    shape(
      [
        [x0, side, 0.45],
        [x1, side, 0.45],
        [x1, side, H],
        [x0, side, H],
      ],
      sidePaint,
    );
    shape(
      [
        [x0 + 0.15, side, 1.38],
        [x1 - 0.24, side, 1.38],
        [x1 - 0.24, side, H - 0.36],
        [x0 + 0.15, side, H - 0.36],
      ],
      "#284953",
    );
    materialFace(
      busLayer,
      pt(x0 + 0.15, side, H - 0.36),
      pt(x1 - 0.24, side, H - 0.36),
      pt(x0 + 0.15, side, 1.38),
      [387, 295, 378, 151],
      0.84,
    );
    for (let x = x0 + 1.4; x < x1 - 0.2; x += 1.45) line([x, side, 1.38], [x, side, H - 0.36], "#b6c7ba", 0.1);
    shape(
      [
        [x0, -W / 2, H],
        [x1, -W / 2, H],
        [x1, W / 2, H],
        [x0, W / 2, H],
      ],
      "#e4e4d4",
    );
    const end = leading > 0 ? x1 : x0;
    shape(
      [
        [end, -W / 2, 0.5],
        [end, W / 2, 0.5],
        [end, W / 2, H],
        [end, -W / 2, H],
      ],
      cs,
    );
    shape(
      [
        [end, -W * 0.42, 1.48],
        [end, W * 0.42, 1.48],
        [end, W * 0.42, H - 0.25],
        [end, -W * 0.42, H - 0.25],
      ],
      "#324e57",
    );
    for (const x of [x0 + (x1 - x0) * 0.21, x0 + (x1 - x0) * 0.79]) {
      const [xx, yy] = pt(x, side, 0.58);
      busLayer.fillStyle = "#42463f";
      busLayer.beginPath();
      busLayer.ellipse(xx, yy, 0.49 * z, 0.48 * z, 0, 0, Math.PI * 2);
      busLayer.fill();
    }
  };
  if (t.group === "MA") shell(-L / 2, L / 2);
  else {
    const segments = [
      [-L / 2, -0.52],
      [0.52, L / 2],
    ];
    if (leading < 0) segments.reverse();
    shape(
      [
        [-0.57, side * 0.89, 0.55],
        [0.57, side * 0.89, 0.55],
        [0.57, side * 0.89, H - 0.25],
        [-0.57, side * 0.89, H - 0.25],
      ],
      "#626966",
    );
    shape(
      [
        [-0.58, -W * 0.43, H - 0.24],
        [0.58, -W * 0.43, H - 0.24],
        [0.58, W * 0.43, H - 0.24],
        [-0.58, W * 0.43, H - 0.24],
      ],
      "#9a9d94",
    );
    for (const [x0, x1] of segments) shell(x0, x1);
  }
  const doorSide = v.event?.d.side ?? (t.group === "MA" ? -1 : 1);
  for (const x of [L * 0.33, -L * 0.34]) {
    const y = doorSide * W * 0.51,
      open = v.doors || 0;
    if (doorSide === near) {
      shape(
        [
          [x - 0.65, y, 0.43],
          [x + 0.65, y, 0.43],
          [x + 0.65, y, H - 0.35],
          [x - 0.65, y, H - 0.35],
        ],
        "#273c3c",
      );
      for (const s of [-1, 1]) {
        const a = x + s * (0.04 + open * 0.48),
          b = x + s * 0.64;
        shape(
          [
            [a, y, 0.56],
            [b, y, 0.56],
            [b, y, H - 0.42],
            [a, y, H - 0.42],
          ],
          sidePaint,
        );
        shape(
          [
            [a, y, 1.45],
            [b, y, 1.45],
            [b, y, H - 0.58],
            [a, y, H - 0.58],
          ],
          "#718f94",
        );
      }
      if (open > 0.1) line([x - 0.58, y, 0.49], [x + 0.58, y, 0.49], "#eed294", 0.14);
    }
  }
  shape(
    [
      [-L * 0.14, -0.5, H + 0.15],
      [L * 0.11, -0.5, H + 0.15],
      [L * 0.11, 0.5, H + 0.15],
      [-L * 0.14, 0.5, H + 0.15],
    ],
    "#b7bcaf",
  );
  busLayer.restore();
}
export function exchangeKey(t, slot, i) {
  return [t.id, t.d, slot, i].join(",");
}
function seeExchange(replay = null) {
  stopTour();
  closePanel();
  updateSelection(null);
  if (!pedestrianState.streetLifeVisible) document.querySelector("#ped-layer").click();
  let best,
    rank = Infinity;
  for (const t of transitTracks.filter((t) => !t.rail))
    for (let j = 0; j < t.count; j++) {
      const v = transitPosition(t, j),
        clock = v.clock;
      for (let i = 0; i < t.table.length; i++) {
        const r = t.table[i],
          d = t.landings[i],
          dt = (r[1] - clock + t.duration) % t.duration;
        if (r[2] - r[1] < 9 || !d.model || d.model.k === "access" || length(d.p, metroOrigin) > 9200) continue;
        const openSide = plane(localToMap(d, 0, d.side))[1] > plane(d.p)[1];
        const covered = d.p[0] > min[0] && d.p[0] < max[0] && d.p[1] > min[1] && d.p[1] < max[1];
        const score =
          replay && replay === exchangeKey(t, j, i)
            ? -1
            : Math.abs(dt - 3) + (!openSide ? 9 : 0) + (covered ? 12 : 0) + (t.group === "MC" ? 0 : 3);
        if (score < rank) {
          best = {
            d,
            t,
            dt,
            slot: j,
            i,
          };
          rank = score;
        }
      }
    }
  if (!best) return;
  enterCity();
  platformState.boardingFocus = best.d.model;
  platformState.boardingRun = best;
  const [x, y] = plane(best.d.p);
  glide({
    x,
    y: y - 1,
    z: Math.min(zoomMax, 7.8),
  });
  showTip(best.d.model.n, transitGroups[best.t.group].name + " · " + best.t.id.split("-")[1]);
}

export function initPlatformState() {
  roofMasks = new WeakMap();
  platformState.boardingFocus = null;
  platformState.boardingRun = null;
  callsAtStops = new Map();
  platformState.passengerActors = [];
  platformState.exchangeHits = [];
  dockStops();
}

export {
  alignBus,
  busBody,
  canopySections,
  collectExchange,
  drawPassengers,
  materialFace,
  platformDetails,
  platformState,
  seeExchange,
};
