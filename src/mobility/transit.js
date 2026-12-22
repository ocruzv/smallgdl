import { world } from "../experiences/calendar.js";
import { paintValley } from "../tiles/valley-ground.js";
import { plazaDeck } from "../places/plaza-tapatia.js";
import {
  busLayer,
  clamp,
  cosine,
  length,
  lerp,
  plane,
  scene,
  sine,
  tilt,
  tip,
  viewport,
} from "../core/viewport.js";
import { pathInView, prepareStreetPath, streetPoint } from "./road-vehicles.js";
import { closePanel, stopTour } from "../ui/explorer.js";
import { glide, showTip, updateSelection } from "../core/navigation.js";
import {
  highEnoughToSee,
  metroClip,
  metroOrigin,
  regionRadius,
  visibleBox,
} from "../tiles/metropolis.js";
import { cameraPoint, groundTransform, polygon, segment } from "../render/geometry.js";
import { clockState, elapsed } from "./animation.js";
import { inCoveredStation, visitStationModel } from "../places/civic.js";
import { alignBus, busBody, collectExchange, drawPassengers, platformState } from "./platforms.js";
import { flightState } from "../sky/flights.js";
import { pedestrianState } from "./pedestrians.js";
import { areaOnScreen } from "../render/architecture.js";

const transitState = {
  networkWide: undefined,
  chosenGroup: undefined,
  showStops: undefined,
  stationHits: undefined,
};

const transitGroups = {
  L1: {
    name: "Línea 1",
    extent: "Auditorio – Periférico Sur",
    color: "#a32f40",
  },
  L2: {
    name: "Línea 2",
    extent: "Juárez – Tetlán",
    color: "#24824e",
  },
  L3: {
    name: "Línea 3",
    extent: "Arcos de Zapopan – Central de Autobuses",
    color: "#ae3876",
  },
  L4: {
    name: "Línea 4",
    extent: "Las Juntas – Tlajomulco Centro",
    color: "#bc6418",
  },
  MC: {
    name: "Macro Calzada",
    extent: "Parador y exprés",
    color: "#167c80",
  },
  MP: {
    name: "Macro Periférico",
    extent: "Troncales T01 a T04",
    color: "#714aa0",
  },
  MA: {
    name: "Macro Aeropuerto",
    extent: "Línea 5 · Troncales T01 a T03",
    color: "#286b98",
  },
};
let transitTracks;
let subwayStops;
let stationIndex;
let projectedBounds;
let strokeByGroup;
let networkStations;
let transitHits = [];
function networkFloor() {
  return Math.min(
    viewport.width / (projectedBounds[2] - projectedBounds[0] + 3500),
    viewport.height / (projectedBounds[3] - projectedBounds[1] + 3000),
  );
}
function fullNetwork() {
  stopTour();
  closePanel();
  transitState.networkWide = true;
  transitState.chosenGroup = null;
  updateSelection(null);
  tip.hidden = true;
  viewport.zoomMin = Math.min(viewport.zoomMin, networkFloor());
  glide({
    x: (projectedBounds[0] + projectedBounds[2]) / 2,
    y: (projectedBounds[1] + projectedBounds[3]) / 2,
    z: networkFloor(),
  });
}
function drawOuterGround() {
  viewport.city.save();
  groundTransform(viewport.city);
  viewport.city.scale(1, -1);
  paintValley(viewport.city);
  viewport.city.restore();
  if (viewport.camera.z >= 0.92) {
    const [l, b, r, t] = visibleBox(30);
    if (
      [
        [l, b],
        [l, t],
        [r, b],
        [r, t],
      ].some((p) => length(p, metroOrigin) > regionRadius)
    )
      drawTrackBeds();
  }
}
// At street scale only an explicit network view shows what is below ground.
function showTunnels(group, z) {
  return z < 0.92 || transitState.networkWide || transitState.chosenGroup === group;
}
function drawNetwork() {
  const z = viewport.camera.z;
  transitState.stationHits = [];
  if (transitState.networkWide && z < 0.17) {
    viewport.city.fillStyle = "rgba(247,242,223," + 0.32 * clamp((0.17 - z) / 0.1, 0, 1) + ")";
    viewport.city.fillRect(0, 0, viewport.width, viewport.height);
  }
  viewport.city.save();
  if (!transitState.networkWide) metroClip(viewport.city);
  viewport.city.translate(viewport.width / 2, viewport.height / 2);
  viewport.city.scale(z, z);
  viewport.city.translate(-viewport.camera.x, -viewport.camera.y);
  viewport.city.lineJoin = "round";
  viewport.city.lineCap = "round";
  const baseWidth = transitState.networkWide && z < 0.17 ? 2.75 : z < 0.5 ? 1.9 : 1.55;
  for (const [group, shapes] of strokeByGroup) {
    const selected = group === transitState.chosenGroup;
    const near = z >= 0.92,
      railGroup = group.startsWith("L");
    const masked = near && !railGroup ? streetRoute(group) : null;
    viewport.city.save();
    if (group === "MC" && near && !selected && !transitState.networkWide) {
      // At street scale the square covers the tunnel. Network views still show the full route.
      const clip = new Path2D();
      const halfWidth = viewport.width / (2 * z),
        halfHeight = viewport.height / (2 * z);
      clip.rect(viewport.camera.x - halfWidth, viewport.camera.y - halfHeight, 2 * halfWidth, 2 * halfHeight);
      plazaDeck.forEach((point, i) => {
        const [u, v] = plane(point);
        if (i) clip.lineTo(u, v);
        else clip.moveTo(u, v);
      });
      clip.closePath();
      viewport.city.clip(clip, "evenodd");
    }
    for (const kind of ["s", "v", "u"]) {
      if (kind === "u" && !showTunnels(group, z)) continue;
      if (near && railGroup && kind !== "u") continue;
      const path = masked && kind === "s" ? masked : shapes[kind];
      viewport.city.setLineDash(kind === "u" ? [Math.max(4, 4 / z), Math.max(3, 2.7 / z)] : []);
      viewport.city.globalAlpha =
        (transitState.chosenGroup && !selected ? 0.43 : 1) * (z > 0.68 && !selected ? 0.62 : 0.96);
      viewport.city.strokeStyle = "#fff8e4";
      viewport.city.lineWidth = (baseWidth + (selected ? 2.6 : 1.3)) / z;
      viewport.city.stroke(path);
      viewport.city.strokeStyle = transitGroups[group].color;
      viewport.city.lineWidth = (baseWidth + (selected ? 1.05 : 0)) / z;
      viewport.city.stroke(path);
    }
    viewport.city.restore();
  }
  viewport.city.restore();
  if (!transitState.showStops) return;
  viewport.city.save();
  if (!transitState.networkWide) metroClip(viewport.city);
  for (const s of networkStations) {
    if (z > 1.15 && s.models?.size) continue;
    const focus = transitState.chosenGroup && s.groups.has(transitState.chosenGroup),
      big = s.groups.size > 1 || focus;
    if (z < 0.22 && !big) continue;
    if (!transitState.networkWide && length(s.p, metroOrigin) > regionRadius) continue;
    const [x, y] = cameraPoint(s.p, s.lift);
    if (x < 5 || x > viewport.width - 5 || y < 5 || y > viewport.height - 5) continue;
    const radius = z < 0.25 ? 2.2 : big ? 4.1 : 3.0;
    viewport.city.beginPath();
    viewport.city.arc(x, y, radius, 0, 2 * Math.PI);
    viewport.city.fillStyle = "#fff8e8";
    viewport.city.strokeStyle = transitGroups[focus ? transitState.chosenGroup : [...s.groups][0]].color;
    viewport.city.lineWidth = big ? 1.8 : 1.25;
    viewport.city.fill();
    viewport.city.stroke();
    transitState.stationHits.push({
      s,
      x,
      y,
    });
  }
  viewport.city.restore();
}
function transitPosition(t, slot) {
  const event = world.event;
  const delay = !t.rail && event?.id === "prisa" ? Math.max(0, elapsed - event.start) * 0.82 : 0;
  const time = (Math.max(0, elapsed - delay) + t.phase + (slot * t.duration) / t.count) % t.duration;
  const a = t.table;
  let lo = 0,
    hi = a.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (a[mid][1] <= time) lo = mid;
    else hi = mid - 1;
  }
  const now = a[lo],
    next = a[Math.min(lo + 1, a.length - 1)];
  const m =
    time <= now[2]
      ? now[0]
      : lerp(now[0], next[0], clamp((time - now[2]) / Math.max(1, next[1] - now[2]), 0, 1));
  const kind = t.grade.findLast((s) => s[0] <= m)?.[1] || "s";
  return {
    t,
    slot,
    m,
    kind,
    row: lo,
    clock: time,
    ...streetPoint(t, m),
  };
}
function drawRailUnit(v) {
  const { t, m, kind } = v,
    z = viewport.camera.z,
    lift = kind === "v" ? 7 : 0,
    c = transitGroups[t.group].color;
  const carLength = t.group === "L3" ? 16 : 13;
  for (let j = 0; j < (t.group === "L3" ? 3 : 2); j++) {
    const d = m - j * (carLength + 1);
    if (d < 0) continue;
    const { p, angle } = streetPoint(t, d);
    if (!highEnoughToSee(p, lift + 3) || inCoveredStation(p, t.group)) continue;
    const cos = Math.cos(angle),
      sin = Math.sin(angle),
      pt = (a, b, h) => cameraPoint([p[0] + a * cos - b * sin, p[1] + a * sin + b * cos], lift + h);
    const half = carLength * 0.5,
      w = 1.55;
    const face = (q, color) =>
      polygon(
        busLayer,
        q.map((v) => pt(...v)),
        color,
      );
    const near = plane([p[0] - sin, p[1] + cos])[1] > plane(p)[1] ? w : -w;
    face(
      [
        [-half, near, 0.55],
        [half, near, 0.55],
        [half, near, 3.55],
        [-half, near, 3.55],
      ],
      "#ddd8c8",
    );
    face(
      [
        [-half, near, 0.75],
        [half, near, 0.75],
        [half, near, 1.38],
        [-half, near, 1.38],
      ],
      c,
    );
    face(
      [
        [-half + 0.65, near, 1.65],
        [half - 0.75, near, 1.65],
        [half - 0.75, near, 3.0],
        [-half + 0.65, near, 3.0],
      ],
      "#374f59",
    );
    for (let x = -half + 2.4; x < half - 1; x += 2.2)
      segment(busLayer, pt(x, near, 1.6), pt(x, near, 3.1), "#c1c6c1", Math.max(0.45, 0.16 * z));
    face(
      [
        [-half, -w, 3.55],
        [half, -w, 3.55],
        [half, w, 3.55],
        [-half, w, 3.55],
      ],
      "#f3ead5",
    );
    face(
      [
        [-3, -0.78, 3.66],
        [2, -0.78, 3.66],
        [2, 0.78, 3.66],
        [-3, 0.78, 3.66],
      ],
      "#b7bab3",
    );
    const nose = plane([p[0] + cos, p[1] + sin])[1] > plane(p)[1] ? half : -half;
    face(
      [
        [nose, -w, 0.65],
        [nose, w, 0.65],
        [nose, w, 3.55],
        [nose, -w, 3.55],
      ],
      c,
    );
    face(
      [
        [nose, -1.23, 1.65],
        [nose, 1.23, 1.65],
        [nose, 1.23, 3.05],
        [nose, -1.23, 3.05],
      ],
      "#334c59",
    );
  }
}
function drawTransitVehicles() {
  transitHits = [];
  clockState.drawnBuses = [];
  platformState.passengerActors = [];
  platformState.exchangeHits = [];
  const z = viewport.camera.z,
    units = [];
  if (flightState.skyMode && z < 0.24) return;
  busLayer.save();
  if (!transitState.networkWide) metroClip(busLayer);
  for (const t of transitTracks) {
    if (!pathInView(t, 120)) continue;
    for (let j = 0; j < t.count; j++) {
      const v = transitPosition(t, j);
      if (v.kind === "u" && !showTunnels(t.group, z)) continue;
      if (!t.rail) {
        alignBus(v);
        if (pedestrianState.streetLifeVisible && z > 0.95) collectExchange(v);
      }
      if (areaOnScreen(v.p, 38 + 22 / z)) units.push(v);
    }
  }
  platformState.passengerActors.sort((a, b) => a.screen[1] - b.screen[1]);
  drawPassengers(false);
  for (const v of units) {
    const t = v.t,
      c = transitGroups[t.group].color;
    if (!transitState.networkWide && length(v.p, metroOrigin) > regionRadius) continue;
    const underground = v.kind === "u",
      lift = v.kind === "v" ? 7 : 0;
    const [x, y] = cameraPoint(v.p, lift + (underground ? 0 : 2.5));
    if (x < -30 || x > viewport.width + 30 || y < -30 || y > viewport.height + 30) continue;
    if (!underground && z > 0.62 && !highEnoughToSee(v.p, lift + 3.7)) continue;
    if (z < 0.47 || underground) {
      const angle = Math.atan2(
        (Math.cos(v.angle) * sine - Math.sin(v.angle) * cosine) * tilt,
        Math.cos(v.angle) * cosine + Math.sin(v.angle) * sine,
      );
      const w = underground ? clamp(6.5 * z, 4.6, 14) : clamp(z * 10, 3, 6),
        h = underground ? clamp(z * 2.3, 1.8, 4) : 1.9;
      busLayer.save();
      busLayer.translate(x, y);
      busLayer.rotate(angle);
      busLayer.beginPath();
      busLayer.roundRect(-w, -h, 2 * w, 2 * h, h);
      busLayer.fillStyle = c;
      busLayer.fill();
      busLayer.strokeStyle = "#fff6e5";
      busLayer.lineWidth = 1;
      busLayer.stroke();
      if (underground && z > 1) {
        busLayer.fillStyle = "#f9eecf";
        busLayer.fillRect(-w * 0.43, -h * 0.43, 0.8, 2 * h * 0.43);
        busLayer.fillRect(w * 0.28, -h * 0.43, 0.8, 2 * h * 0.43);
      }
      busLayer.restore();
    } else if (t.rail) drawRailUnit(v);
    else if (!inCoveredStation(v.p, t.group)) busBody(v);
    transitHits.push({
      ...v,
      x,
      y,
    });
    if (t.group === "MC")
      clockState.drawnBuses.push({
        ...v,
        x,
        y,
        direction: String(t.d),
      });
  }
  drawPassengers(true);
  busLayer.restore();
}
function showUnit(v) {
  const code = v.t.rail
    ? "Mi Tren · " + v.t.group
    : transitGroups[v.t.group].name + " · " + v.t.id.split("-")[1];
  showTip(code, "Hacia " + v.t.to + (v.kind === "u" ? " · Subterráneo" : v.kind === "v" ? " · Viaducto" : ""));
}
function visitLine(group) {
  closePanel();
  stopTour();
  updateSelection(null);
  transitState.networkWide = true;
  transitState.chosenGroup = group;
  viewport.zoomMin = Math.min(viewport.zoomMin, networkFloor());
  const goal = {
    L1: [-2000, -2800],
    L2: scene.landmarks.theatre,
    L3: scene.metroPlaces.basilica.point,
    L4: [0, -8000],
    MC: [0, -550],
    MP: [-3700, 5800],
    MA: [-1500, -2800],
  }[group];
  let choice = null,
    score = Infinity;
  for (const t of transitTracks.filter((t) => t.group === group))
    for (let j = 0; j < t.count; j++) {
      const v = transitPosition(t, j),
        rank = length(v.p, goal) + (v.kind === "u" && group !== "L2" ? 10000 : 0);
      if (rank < score) {
        choice = v;
        score = rank;
      }
    }
  const [x, y] = plane(choice.p);
  const inside = length(choice.p, metroOrigin) < regionRadius - 260;
  glide({
    x,
    y: y - 8,
    z: inside ? (viewport.width < 550 ? 3.1 : 3.6) : 0.53,
  });
  showUnit(choice);
}
function stationView(s) {
  visitStationModel(s);
}

// The grade is sampled from the mapped rail network. Pier spacing and the structural section are illustrative.
let visibleRails;
const railCell = 64;
function treeOnTracks(o) {
  const [x, y] = o.pt,
    paths = visibleRails.get(Math.floor(x / railCell) + "," + Math.floor(y / railCell));
  if (!paths) return false;
  const buffer = 3.2 + Math.min(2, o.size * 0.18);
  return paths.some(([ax, ay, dx, dy, len2]) => {
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / len2, 0, 1);
    return Math.hypot(x - ax - t * dx, y - ay - t * dy) < buffer;
  });
}
function drawTrackBeds() {
  visibleRails.clear();
  const z = viewport.camera.z;
  if (z < 0.9) return;
  const bounds = visibleBox(38);
  const rail = new Path2D(),
    deck = new Path2D(),
    thickness = new Path2D(),
    shade = new Path2D(),
    posts = new Path2D(),
    sleepers = new Path2D();
  const stroke = (path, color, m) => {
    viewport.city.strokeStyle = color;
    viewport.city.lineWidth = m * z;
    viewport.city.stroke(path);
  };
  const edge = (path, p, q) => {
    path.moveTo(...p);
    path.lineTo(...q);
  };
  for (const t of transitTracks) {
    if (!t.rail || t.group === "L2") continue;
    for (let i = 1; i < t.pts.length; i++) {
      const a = t.pts[i - 1],
        b = t.pts[i];
      if (
        Math.max(a[0], b[0]) < bounds[0] ||
        Math.min(a[0], b[0]) > bounds[2] ||
        Math.max(a[1], b[1]) < bounds[1] ||
        Math.min(a[1], b[1]) > bounds[3]
      )
        continue;
      const lo = t.distances[i - 1],
        hi = t.distances[i],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        len = hi - lo;
      if (len < 0.1) continue;
      const ux = dx / len,
        uy = dy / len;
      const to = (d, offset, h) =>
        cameraPoint([a[0] + ux * (d - lo) - uy * offset, a[1] + uy * (d - lo) + ux * offset], h);
      for (let g = 0; g < t.grade.length; g++) {
        const [start, kind] = t.grade[g],
          l = Math.max(lo, start),
          r = Math.min(hi, t.grade[g + 1]?.[0] ?? hi);
        if (kind === "u" || r <= l) continue;
        const ax = a[0] + ux * (l - lo),
          ay = a[1] + uy * (l - lo),
          bx = a[0] + ux * (r - lo),
          by = a[1] + uy * (r - lo);
        const seg = [ax, ay, bx - ax, by - ay, (r - l) * (r - l)];
        for (
          let col = Math.floor((Math.min(ax, bx) - 6) / railCell);
          col <= Math.floor((Math.max(ax, bx) + 6) / railCell);
          col++
        ) {
          for (
            let row = Math.floor((Math.min(ay, by) - 6) / railCell);
            row <= Math.floor((Math.max(ay, by) + 6) / railCell);
            row++
          ) {
            const id = col + "," + row;
            if (!visibleRails.has(id)) visibleRails.set(id, []);
            visibleRails.get(id).push(seg);
          }
        }
        const elevation = kind === "v" ? 7 : 0.19;
        if (kind === "v") {
          edge(shade, to(l, -2.4, 0), to(r, -2.4, 0));
          if (!t.d) for (let d = Math.ceil(l / 41) * 41; d < r; d += 41) edge(posts, to(d, 0, 0), to(d, 0, 6));
          edge(thickness, to(l, 0, 5.5), to(r, 0, 5.5));
        }
        edge(deck, to(l, 0, elevation), to(r, 0, elevation));
        if (z > 1.45)
          for (let d = Math.ceil(l / 2.4) * 2.4; d < r; d += 2.4)
            edge(sleepers, to(d, -1.1, elevation + 0.1), to(d, 1.1, elevation + 0.1));
        for (const offset of [-0.73, 0.73])
          edge(rail, to(l, offset, elevation + 0.24), to(r, offset, elevation + 0.24));
      }
    }
  }
  viewport.city.save();
  viewport.city.lineCap = "round";
  viewport.city.lineJoin = "round";
  stroke(shade, "#45403744", 5.6);
  stroke(posts, "#928878", 1.75);
  stroke(thickness, "#968b77", 4.8);
  stroke(deck, "#c7bda6", 4.8);
  stroke(sleepers, "#998d79", 0.37);
  stroke(rail, "#665f56", 0.3);
  viewport.city.restore();
}
function streetRoute(group) {
  const result = new Path2D(),
    [l, b, r, t] = visibleBox(12);
  for (const tr of transitTracks) {
    if (tr.group !== group || tr.rail) continue;
    for (let i = 1; i < tr.pts.length; i++) {
      const a = tr.pts[i - 1],
        q = tr.pts[i];
      if (
        Math.max(a[0], q[0]) < l ||
        Math.min(a[0], q[0]) > r ||
        Math.max(a[1], q[1]) < b ||
        Math.min(a[1], q[1]) > t
      )
        continue;
      const lo = tr.distances[i - 1],
        len = tr.distances[i] - lo;
      const steps = Math.max(1, Math.ceil(len / 6));
      let pen = false;
      for (let j = 0; j <= steps; j++) {
        const f = j / steps,
          p = [lerp(a[0], q[0], f), lerp(a[1], q[1], f)],
          grade = tr.grade.findLast((s) => s[0] <= lo + len * f)?.[1];
        if (grade === "u" || !highEnoughToSee(p, 0.9)) {
          pen = false;
          continue;
        }
        if (pen) result.lineTo(...plane(p));
        else result.moveTo(...plane(p));
        pen = true;
      }
    }
  }
  return result;
}
let terminalNames;
function drawNetworkTerminals() {
  const z = viewport.camera.z;
  if (!transitState.networkWide || z >= 0.17) return;
  const placed = [],
    seen = new Set();
  viewport.city.save();
  viewport.city.font = "600 " + (viewport.width < 600 ? 10 : 12) + 'px "DM Sans",sans-serif';
  viewport.city.textBaseline = "middle";
  for (const [key, group] of terminalNames) {
    const s = (stationIndex.get(key) || []).find((s) => s.groups.has(group));
    if (!s || seen.has(key)) continue;
    seen.add(key);
    const [px, py] = cameraPoint(s.p);
    const code = group === "MA" ? "L5" : group;
    const name = s.name,
      w = viewport.city.measureText(name).width + 9,
      badge = viewport.city.measureText(code).width + 8,
      h = 18;
    if (px < 0 || px > viewport.width || py < 0 || py > viewport.height) continue;
    const candidates = [
      [7, -h - 2],
      [-w - badge - 7, -h - 2],
      [7, 4],
      [-w - badge - 7, 4],
      [6, 17],
      [-w - badge - 6, 17],
    ];
    for (const [dx, dy] of candidates) {
      const x = px + dx,
        y = py + dy;
      if (
        x < 2 ||
        x + badge + w > viewport.width - 3 ||
        (y < 57 && x < Math.min(490, viewport.width)) ||
        y < 5 ||
        y + h > viewport.height - 14 ||
        placed.some((a) => x < a[2] + 4 && x + w + badge + 4 > a[0] && y < a[3] + 2 && y + h + 2 > a[1])
      )
        continue;
      viewport.city.fillStyle = "#fffaecf5";
      viewport.city.beginPath();
      viewport.city.roundRect(x, y, badge + w, h, 3);
      viewport.city.fill();
      viewport.city.fillStyle = transitGroups[group].color;
      viewport.city.beginPath();
      viewport.city.roundRect(x, y, badge, h, [3, 0, 0, 3]);
      viewport.city.fill();
      viewport.city.fillStyle = "white";
      viewport.city.fillText(code, x + 4, y + h / 2);
      viewport.city.fillStyle = "#352d23";
      viewport.city.fillText(name, x + badge + 4, y + h / 2);
      placed.push([x, y, x + w + badge, y + h]);
      transitState.stationHits.push({
        s,
        x: x + (badge + w) / 2,
        y: y + h / 2,
        box: [x, y, x + w + badge, y + h],
      });
      break;
    }
  }
  viewport.city.restore();
}

export function initTransitState() {
  transitTracks = scene.network.lines.map((r, i) => {
    const t = Object.assign(prepareStreetPath(r.pts, i), r);
    t.group = r.id.startsWith("MT-") ? r.id.slice(3) : r.id.slice(0, 2);
    t.duration = t.table.at(-1)[2];
    t.count = Math.max(1, Math.round(t.duration / Math.max(60, t.headway)));
    t.phase = ((i * 0.618034 + 0.21) % 1) * t.duration;
    // Start at recognizable places, then advance every unit by its own published stop times.
    const nearStation = (name, offset) => {
      const stop = t.table.find((s) => scene.network.stops[s[3]][0] === name);
      if (stop) t.phase = stop[1] + offset;
    };
    if (t.group === "L2" && r.d === 0) nearStation("Plaza Universidad", -14);
    if (t.group === "L3" && r.d === 1) nearStation("Guadalajara Centro", -6);
    if (t.id === "MC-T01" && r.d === 0) nearStation("San Juan De Dios", -10);
    if (t.group === "L4" && r.d === 1) t.phase = 52;
    t.rail = t.id.startsWith("MT-");
    if (t.group === "MC") {
      const ports = [
        [224.3, 55.7],
        [181.6, -28.3],
      ];
      const ds = ports
        .map((p) => t.distances[t.pts.reduce((j, q, n) => (length(q, p) < length(t.pts[j], p) ? n : j), 0)])
        .sort((a, b) => a - b);
      t.grade = [
        [0, "s"],
        [ds[0], "u"],
        [ds[1], "s"],
      ];
    }
    if (!t.grade.length) t.grade = [[0, "s"]];
    return t;
  });
  subwayStops = scene.network.stops;
  stationIndex = new Map();
  projectedBounds = [Infinity, Infinity, -Infinity, -Infinity];
  strokeByGroup = new Map();
  for (const t of transitTracks) {
    for (const pt of t.pts) {
      const [u, v] = plane(pt);
      projectedBounds[0] = Math.min(projectedBounds[0], u);
      projectedBounds[1] = Math.min(projectedBounds[1], v);
      projectedBounds[2] = Math.max(projectedBounds[2], u);
      projectedBounds[3] = Math.max(projectedBounds[3], v);
    }
    let layers = strokeByGroup.get(t.group);
    if (!layers)
      strokeByGroup.set(
        t.group,
        (layers = {
          u: new Path2D(),
          s: new Path2D(),
          v: new Path2D(),
        }),
      );
    t.grade.forEach(([start, kind], i) => {
      const end = t.grade[i + 1]?.[0] ?? t.total,
        draw = layers[kind],
        base = kind === "v" ? 7 : 0;
      const add = (pt, first) => {
        const [u, v] = plane(pt, base);
        if (first) draw.moveTo(u, v);
        else draw.lineTo(u, v);
      };
      add(streetPoint(t, start).p, true);
      t.pts.forEach((p, n) => {
        if (t.distances[n] > start && t.distances[n] < end) add(p, false);
      });
      add(streetPoint(t, end).p, false);
    });
    for (const [m, , , sid] of t.table) {
      const [name, x, y] = subwayStops[sid],
        key = name
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/\s+[12]$/, "");
      const bucket = stationIndex.get(key) || [];
      let stop = bucket.find((s) => length(s.p, [x, y]) < 200);
      if (!stop) {
        stop = {
          name: name.replace(/\s+[12]$/, ""),
          p: [x, y],
          groups: new Set(),
          codes: new Set(),
          lift: t.grade.findLast((g) => g[0] <= m)?.[1] === "v" ? 7 : 0,
        };
        bucket.push(stop);
        stationIndex.set(key, bucket);
      }
      stop.groups.add(t.group);
      stop.codes.add(t.id);
    }
  }
  networkStations = Array.from(stationIndex.values()).flat();
  transitState.networkWide = false;
  transitState.chosenGroup = null;
  transitState.showStops = true;
  transitState.stationHits = [];
  visibleRails = new Map();
  terminalNames = new Map([
    ["tlajomulco centro", "L4"],
    ["aeropuerto", "MA"],
    ["tetlan", "L2"],
    ["auditorio", "L1"],
    ["arcos de zapopan", "L3"],
    ["barranca de huentitan", "MP"],
    ["fray angelico", "MC"],
    ["central de autobuses", "L3"],
  ]);
}

export {
  drawNetwork,
  drawNetworkTerminals,
  drawOuterGround,
  drawTrackBeds,
  drawTransitVehicles,
  fullNetwork,
  networkFloor,
  networkStations,
  projectedBounds,
  showUnit,
  stationIndex,
  stationView,
  strokeByGroup,
  subwayStops,
  transitGroups,
  transitHits,
  transitPosition,
  transitState,
  transitTracks,
  treeOnTracks,
  visitLine,
};
