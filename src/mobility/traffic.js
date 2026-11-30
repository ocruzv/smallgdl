import {
  highEnoughToSee,
  metroClip,
  metroOrigin,
  outlineBounds,
  regionRadius,
  visibleBox,
} from "../tiles/metropolis.js";
import { clamp, length, lerp, viewport } from "../core/viewport.js";
import { publicStreetRuns } from "../places/venues.js";
import { prepareStreetPath, streetPoint } from "./road-vehicles.js";
import { queueRedraw } from "../core/navigation.js";
import { cameraPoint } from "../render/geometry.js";
import { elapsed } from "./animation.js";

const trafficDemo = [
  {
    type: "Feature",
    geometry: {
      type: "LineString",
      coordinates: [
        [-103.3419175, 20.6752917],
        [-103.3419826, 20.6752885],
        [-103.3422948, 20.6752808],
        [-103.3432288, 20.6752489],
        [-103.3432858, 20.6752503],
        [-103.3433558, 20.6752677],
        [-103.3440733, 20.6752475],
        [-103.3448274, 20.6752232],
        [-103.3456375, 20.6751949],
        [-103.3465055, 20.6751681],
        [-103.3472826, 20.675147],
        [-103.3472947, 20.6751471],
        [-103.3473321, 20.6751465],
        [-103.3473666, 20.675146],
        [-103.3473814, 20.6751461],
        [-103.348042, 20.6751281],
        [-103.3488641, 20.6750989],
        [-103.3496753, 20.6750714],
      ],
    },
    properties: {
      id: "juarez",
      from: "Avenida Juárez",
      iconCategory: 6,
      magnitudeOfDelay: 3,
      timeValidity: "present",
      demoLanes: 2,
    },
  },
  {
    type: "Feature",
    geometry: {
      type: "LineString",
      coordinates: [
        [-103.3397657, 20.6793065],
        [-103.3403104, 20.6782889],
        [-103.3407054, 20.6775751],
      ],
    },
    properties: {
      id: "calzada",
      from: "Calzada Independencia Norte",
      iconCategory: 6,
      magnitudeOfDelay: 2,
      timeValidity: "present",
      demoLanes: 1,
    },
  },
  {
    type: "Feature",
    geometry: {
      type: "LineString",
      coordinates: [
        [-103.3400621, 20.6782991],
        [-103.3401341, 20.6782957],
        [-103.3402514, 20.6782913],
        [-103.3403104, 20.6782889],
        [-103.3407155, 20.6782792],
        [-103.3415984, 20.678267],
        [-103.3418672, 20.6782614],
        [-103.3421745, 20.6782492],
        [-103.3422425, 20.6782472],
        [-103.3424314, 20.6782416],
        [-103.3429642, 20.6782258],
        [-103.3435274, 20.6782038],
        [-103.3439316, 20.6781846],
        [-103.3443731, 20.6781708],
        [-103.3450413, 20.6781511],
        [-103.3458265, 20.6781401],
        [-103.3466282, 20.6781136],
        [-103.3470323, 20.6781051],
        [-103.3474547, 20.6780908],
      ],
    },
    properties: {
      id: "independencia",
      from: "Calle Independencia",
      iconCategory: 6,
      magnitudeOfDelay: 1,
      timeValidity: "present",
      demoLanes: 1,
    },
  },
];
let trafficLonScale;
const trafficStyles = [
  {
    label: "Intensidad sin precisar",
    color: "#846d5b",
  },
  {
    label: "Tráfico ligero",
    color: "#c09330",
    spacing: 44,
    speed: 4.5,
  },
  {
    label: "Tráfico moderado",
    color: "#cc7435",
    spacing: 23,
    speed: 2.4,
  },
  {
    label: "Tráfico pesado",
    color: "#ac4638",
    spacing: 13,
    speed: 0.95,
  },
];
let trafficItems = [];
let trafficTiles;
let visibleTraffic = [];
function trafficPoint(c) {
  if (
    !Array.isArray(c) ||
    !Number.isFinite(c[0]) ||
    !Number.isFinite(c[1]) ||
    Math.abs(c[0]) > 180 ||
    Math.abs(c[1]) > 90
  )
    return null;
  return [(c[0] + 103.3429) * trafficLonScale, (c[1] - 20.6768) * 110700];
}
// Clip each connected run to the actual 10 km disk, including crossings with both ends outside.
function trafficRuns(coords) {
  const runs = [];
  let previous = null,
    run = null;
  for (const coord of coords) {
    const b = trafficPoint(coord),
      a = previous;
    previous = b;
    if (!a || !b) {
      run = null;
      continue;
    }
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      sq = dx * dx + dy * dy;
    if (sq < 0.0025) continue;
    const x = a[0] - metroOrigin[0],
      y = a[1] - metroOrigin[1],
      dot = x * dx + y * dy;
    const discr = dot * dot - sq * (x * x + y * y - regionRadius * regionRadius);
    if (discr <= 0) {
      run = null;
      continue;
    }
    const edge = Math.sqrt(discr),
      entry = Math.max(0, (-dot - edge) / sq),
      exit = Math.min(1, (-dot + edge) / sq);
    if (exit <= entry) {
      run = null;
      continue;
    }
    const start = [a[0] + dx * entry, a[1] + dy * entry],
      end = [a[0] + dx * exit, a[1] + dy * exit];
    if (!run || length(run.at(-1), start) > 0.15) {
      run = [start];
      runs.push(run);
    }
    run.push(end);
    if (exit < 1) run = null;
  }
  return runs;
}
function readTraffic(features, demo = false) {
  const list = [],
    ids = new Set();
  for (const feature of features) {
    const g = feature?.geometry,
      p = feature?.properties;
    if (
      !p ||
      p.iconCategory !== 6 ||
      p.timeValidity === "future" ||
      (p.endTime && Date.parse(p.endTime) <= Date.now()) ||
      !Array.isArray(g?.coordinates)
    )
      continue;
    const id = String(p.id || JSON.stringify(g.coordinates));
    if (ids.has(id)) continue;
    const level = [1, 2, 3].includes(p.magnitudeOfDelay) ? p.magnitudeOfDelay : 0;
    const name = [p.from, p.to].filter(Boolean).join(" → ") || "Embotellamiento reportado";
    let hash = 0;
    for (const c of id) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
    const item = {
      id,
      name,
      level,
      lanes: demo && p.demoLanes === 2 ? 2 : 1,
      delay: p.delay,
      hash,
      runs: [],
      point: null,
    };
    if (g.type === "Point") {
      const pt = trafficPoint(g.coordinates);
      if (!pt || length(pt, metroOrigin) > regionRadius) continue;
      item.point = pt;
    } else if (g.type === "LineString") {
      for (const pts of trafficRuns(g.coordinates).flatMap(publicStreetRuns)) {
        const track = prepareStreetPath(pts, hash % 10007);
        if (track.total < 1) continue;
        track.bounds = outlineBounds(pts);
        item.runs.push(track);
      }
      if (!item.runs.length) continue;
    } else continue;
    list.push(item);
    ids.add(id);
  }
  return list.sort((a, b) => b.level - a.level || (b.delay || 0) - (a.delay || 0));
}
function setTrafficItems(items) {
  trafficItems = items;
  trafficTiles = new Map();
  // Only same-direction traffic on the reported street should join the queue.
  for (const item of items)
    if (item.level)
      for (const tr of item.runs) {
        for (let i = 1; i < tr.pts.length; i++) {
          const a = tr.pts[i - 1],
            b = tr.pts[i],
            len = length(a, b),
            dx = (b[0] - a[0]) / len,
            dy = (b[1] - a[1]) / len;
          const seg = {
              a,
              dx,
              dy,
              len,
            },
            steps = Math.max(1, Math.ceil(len / 36));
          for (let j = 0; j < steps; j++) {
            const t = (j + 0.5) / steps,
              gx = Math.floor(lerp(a[0], b[0], t) / 64),
              gy = Math.floor(lerp(a[1], b[1], t) / 64);
            for (let x = gx - 1; x <= gx + 1; x++)
              for (let y = gy - 1; y <= gy + 1; y++) {
                const key = x + "," + y;
                let cell = trafficTiles.get(key);
                if (!cell) trafficTiles.set(key, (cell = new Set()));
                cell.add(seg);
              }
          }
        }
      }
  queueRedraw();
}
function carIsInQueue(p, angle) {
  const cell = trafficTiles.get(Math.floor(p[0] / 64) + "," + Math.floor(p[1] / 64));
  if (!cell) return false;
  const co = Math.cos(angle),
    si = Math.sin(angle);
  for (const seg of cell) {
    if (co * seg.dx + si * seg.dy < 0.85) continue;
    const x = p[0] - seg.a[0],
      y = p[1] - seg.a[1],
      t = clamp(x * seg.dx + y * seg.dy, 0, seg.len);
    if ((x - t * seg.dx) ** 2 + (y - t * seg.dy) ** 2 < 30.25) return true;
  }
  return false;
}
// Along-route distances inside the viewport. Long incidents can extend kilometres
// beyond the streets on screen, so only their visible portions need moving cars.
function trafficRanges(track) {
  const ranges = [];
  for (let i = 1; i < track.pts.length; i++) {
    const a = cameraPoint(track.pts[i - 1]),
      b = cameraPoint(track.pts[i]);
    let enter = 0,
      leave = 1;
    for (const [axis, max] of [
      [0, viewport.width],
      [1, viewport.height],
    ]) {
      const d = b[axis] - a[axis];
      if (Math.abs(d) < 1e-8) {
        if (a[axis] < -20 || a[axis] > max + 20) {
          leave = -1;
          break;
        }
      } else {
        const u = (-20 - a[axis]) / d,
          v = (max + 20 - a[axis]) / d;
        enter = Math.max(enter, Math.min(u, v));
        leave = Math.min(leave, Math.max(u, v));
      }
    }
    if (leave <= enter) continue;
    const start = lerp(track.distances[i - 1], track.distances[i], enter),
      end = lerp(track.distances[i - 1], track.distances[i], leave);
    const previous = ranges.at(-1);
    if (previous && start <= previous[1] + 0.01) previous[1] = end;
    else ranges.push([start, end]);
  }
  return ranges;
}
function drawTrafficLayer() {
  visibleTraffic = [];
  if (!trafficItems.length) return;
  const box = visibleBox(24),
    z = viewport.camera.z;
  viewport.city.save();
  metroClip(viewport.city);
  viewport.city.lineCap = "round";
  viewport.city.lineJoin = "round";
  for (const item of trafficItems) {
    const style = trafficStyles[item.level];
    if (item.point) {
      const [x, y] = cameraPoint(item.point);
      viewport.city.beginPath();
      viewport.city.arc(x, y, 3.6, 0, Math.PI * 2);
      viewport.city.fillStyle = style.color;
      viewport.city.fill();
      viewport.city.strokeStyle = "#fff2cf";
      viewport.city.lineWidth = 1.2;
      viewport.city.stroke();
    }
    for (const track of item.runs) {
      const b = track.bounds;
      if (b[2] < box[0] || b[0] > box[2] || b[3] < box[1] || b[1] > box[3]) continue;
      const ranges = trafficRanges(track);
      if (!ranges.length) continue;
      visibleTraffic.push({
        item,
        track,
        ranges,
      });
      // At street scale the vehicles take over. Check intervening roofs before laying paint on the road.
      const outline = new Path2D();
      let pen = false;
      if (z < 0.55) {
        for (const pt of track.pts) {
          const [x, y] = cameraPoint(pt);
          if (pen) outline.lineTo(x, y);
          else outline.moveTo(x, y);
          pen = true;
        }
      } else {
        for (const [start, end] of ranges) {
          const steps = Math.max(1, Math.ceil((end - start) / 4));
          pen = false;
          for (let j = 0; j <= steps; j++) {
            const pt = streetPoint(track, lerp(start, end, j / steps)).p,
              [x, y] = cameraPoint(pt);
            if (!highEnoughToSee(pt, 0.9)) {
              pen = false;
              continue;
            }
            if (pen) outline.lineTo(x, y);
            else outline.moveTo(x, y);
            pen = true;
          }
        }
      }
      if (z < 0.55) {
        viewport.city.strokeStyle = "#ffefcb";
        viewport.city.globalAlpha = 0.85;
        viewport.city.lineWidth = z < 0.15 ? 4.3 : 5;
        viewport.city.stroke(outline);
      }
      viewport.city.lineWidth = z < 0.55 ? 2.5 : Math.max(1.8, z * 1.3);
      viewport.city.strokeStyle = style.color;
      viewport.city.globalAlpha = z < 0.55 ? 0.98 : 0.66;
      viewport.city.stroke(outline);
      viewport.city.globalAlpha = 1;
    }
  }
  viewport.city.restore();
}
function collectQueuedCars(add) {
  for (const { item, track, ranges } of visibleTraffic) {
    const style = trafficStyles[item.level];
    if (!style.spacing || track.total < 8) continue;
    const count = Math.max(1, Math.floor(track.total / style.spacing)),
      space = track.total / count;
    for (let lane = 0; lane < item.lanes; lane++) {
      const phase = (track.seed % 37) / 37 + lane * 0.55;
      const beat = elapsed * 0.57 + phase * 6.28;
      const distance =
        elapsed * style.speed + (item.level === 3 ? 1.48 * Math.sin(beat) : 0.45 * Math.sin(beat));
      const shift = (phase * space + distance) % track.total,
        drawn = new Set();
      for (const [start, end] of ranges) {
        const first = Math.floor((start - shift) / space) - 1,
          last = Math.ceil((end - shift) / space) + 1;
        for (let index = first; index <= last; index++) {
          const n = ((index % count) + count) % count;
          if (drawn.has(n)) continue;
          drawn.add(n);
          const seed = (track.seed + lane * 431 + n * 71) >>> 0;
          const jitter = (((seed * 19) % 37) / 37 - 0.5) * space * 0.16;
          const d = (n * space + shift + jitter + track.total) % track.total;
          const alpha = clamp(Math.min(d, track.total - d) / 5, 0, 1);
          const lateral = item.lanes === 2 ? (lane === 0 ? -1.95 : 1.95) : 1.4;
          add(track, d, "car", seed, alpha, false, item, lateral);
        }
      }
    }
  }
}
function trafficHit(x, y) {
  const mouse = [x, y];
  let best = null,
    closest = 8;
  for (const item of trafficItems)
    if (item.point) {
      const distance = length(mouse, cameraPoint(item.point));
      if (distance < closest) {
        best = item;
        closest = distance;
      }
    }
  for (const { item, track } of visibleTraffic) {
    for (let i = 1; i < track.pts.length; i++) {
      const a = track.pts[i - 1],
        b = track.pts[i],
        s = cameraPoint(a),
        t = cameraPoint(b);
      const dx = t[0] - s[0],
        dy = t[1] - s[1],
        n = clamp(((x - s[0]) * dx + (y - s[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      const distance = Math.hypot(x - s[0] - n * dx, y - s[1] - n * dy);
      if (distance >= closest) continue;
      const point = [lerp(a[0], b[0], n), lerp(a[1], b[1], n)];
      if (viewport.camera.z >= 0.55 && !highEnoughToSee(point, 0.9)) continue;
      best = item;
      closest = distance;
    }
  }
  return best;
}

export function initTrafficLayer() {
  trafficLonScale = 111320 * Math.cos((20.6768 * Math.PI) / 180);
  trafficTiles = new Map();
}

export {
  carIsInQueue,
  collectQueuedCars,
  drawTrafficLayer,
  readTraffic,
  setTrafficItems,
  trafficDemo,
  trafficHit,
  trafficLonScale,
  trafficStyles,
};
