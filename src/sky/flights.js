import { busLayer, clamp, length, lerp, plane, rise, scene, tip, viewport } from "../core/viewport.js";
import { localPoint } from "../core/projection.js";
import { metPictures, metroOrigin, regionRadius } from "../tiles/metropolis.js";
import { closePanel, stopTour } from "../ui/explorer.js";
import { glide, queueRedraw, showTip, updateSelection } from "../core/navigation.js";
import { cameraPoint, groundTransform } from "../render/geometry.js";

import { elapsed } from "../mobility/animation.js";
import { transitState } from "../mobility/transit.js";

const flightState = {
  skyMode: undefined,
  planesOn: undefined,
  airMode: undefined,
  archiveStart: undefined,
  archiveElapsed: undefined,
  trackedFlight: undefined,
};

let airArchive;
let localRelay;
let airHits = [];
let archiveIndex = 0;
let airTimer = 0;
let loadingAir = false;
let lastAirStamp = 0;
let airError = false;
let airReadings;
const geoPoint = (lon, lat) => localPoint([lon, lat]);
function archiveTime() {
  const f = airArchive[archiveIndex],
    p = f.pts,
    first = p[0][0],
    duration = p.at(-1)[0] - first;
  return (
    first +
    ((((flightState.archiveStart - first + elapsed - flightState.archiveElapsed) % duration) + duration) %
      duration)
  );
}
function selectArchive(i) {
  archiveIndex = (i + airArchive.length) % airArchive.length;
  const p = airArchive[archiveIndex].pts;
  const near = p.reduce((a, b) =>
    length(geoPoint(a[1], a[2]), metroOrigin) < length(geoPoint(b[1], b[2]), metroOrigin) ? a : b,
  );
  flightState.archiveStart = clamp(near[0] - 12, p[0][0], p.at(-1)[0] - 1);
  flightState.archiveElapsed = elapsed;
}
function flightPoint(f) {
  const h = clamp((f.alt * 0.3048 - 1529) * 0.08, 4, 820),
    [sx, sy] = cameraPoint(f.p);
  return [sx, sy - Math.min(67, h * rise * viewport.camera.z)];
}
function archiveStates() {
  const now = archiveTime(),
    out = [];
  for (const f of airArchive) {
    const pts = f.pts;
    if (now < pts[0][0] || now > pts.at(-1)[0]) continue;
    let k = 1;
    while (k < pts.length - 1 && pts[k][0] < now) k++;
    const a = pts[k - 1],
      b = pts[k],
      u = clamp((now - a[0]) / Math.max(1, b[0] - a[0]), 0, 1);
    const pa = geoPoint(a[1], a[2]),
      pb = geoPoint(b[1], b[2]),
      dx = pb[0] - pa[0],
      dy = pb[1] - pa[1];
    const bearing = Math.hypot(dx, dy) > 1 ? Math.atan2(dx, dy) : ((a[5] ?? b[5] ?? 0) * Math.PI) / 180;
    out.push({
      call: f.call,
      model: f.model,
      p: [lerp(pa[0], pb[0], u), lerp(pa[1], pb[1], u)],
      alt: lerp(a[3], b[3], u),
      bearing,
      stamp: now,
      tail: pts
        .slice(Math.max(0, k - 10), k)
        .filter((p) => now - p[0] < 95)
        .map((p) => geoPoint(p[1], p[2])),
    });
  }
  return out;
}
function liveStates() {
  const now = Date.now() / 1000,
    out = [];
  for (const [call, r] of airReadings) {
    const row = r.last,
      age = now - row[2];
    if (age > 145) continue;
    const dt = clamp(age, 0, 65),
      dir = (row[7] * Math.PI) / 180,
      speed = row[6] * 0.514444,
      p = geoPoint(row[3], row[4]);
    out.push({
      call,
      model: row[1],
      p: [p[0] + dt * speed * Math.sin(dir), p[1] + dt * speed * Math.cos(dir)],
      alt: row[5],
      bearing: dir,
      stamp: row[2],
      tail: r.tail.map((v) => geoPoint(v[3], v[4])),
    });
  }
  return out;
}
const activeAir = () => (flightState.airMode === "live" ? liveStates() : archiveStates());
function airText() {
  if (flightState.airMode === "archive")
    return (
      "Archivo ADS-B · " +
      new Date(archiveTime() * 1000).toLocaleDateString("es-MX", {
        timeZone: "America/Mexico_City",
        day: "numeric",
        month: "short",
      })
    );
  if (!lastAirStamp) return airError ? "Sin señal reciente" : "Consultando ADS-B…";
  if (Date.now() / 1000 - lastAirStamp > 145) return "Sin señal reciente";
  const count = liveStates().length;
  return (
    (airError ? "Última lectura" : "En vivo") +
    " · " +
    (count === 1 ? "1 vuelo" : count + " vuelos") +
    " · " +
    new Date(lastAirStamp * 1000).toLocaleTimeString("es-MX", {
      timeZone: "America/Mexico_City",
      hour: "2-digit",
      minute: "2-digit",
    })
  );
}
function updateSkyUI() {
  const status = document.querySelector("#air-status");
  if (!status) return;
  status.textContent = airText();
  const pick = document.querySelector("#air-mode");
  if (pick) pick.value = flightState.airMode;
  document.querySelector("#air-next").hidden = flightState.airMode !== "archive";
  const key = document.querySelector("#sky-badge");
  key.hidden = !flightState.skyMode;
  key.textContent = flightState.skyMode ? status.textContent : "";
}
async function pollAir() {
  clearTimeout(airTimer);
  if (loadingAir || !localRelay || !flightState.planesOn || document.hidden || flightState.airMode !== "live")
    return;
  loadingAir = true;
  try {
    const rsp = await fetch("./api/vuelos", {
      cache: "no-store",
      signal: AbortSignal.timeout(11000),
    });
    if (!rsp.ok) throw Error();
    const data = await rsp.json();
    if (
      !Array.isArray(data.aircraft) ||
      !Number.isFinite(data.time) ||
      Math.abs(Date.now() / 1000 - data.time) > 160
    )
      throw Error();
    if (lastAirStamp < data.time) {
      const present = new Set();
      for (const row of data.aircraft) {
        if (!Array.isArray(row) || row.length !== 8 || !row.slice(2).every(Number.isFinite)) continue;
        const id = row[0];
        present.add(id);
        const prev = airReadings.get(id),
          tail = prev && row[2] - prev.last[2] < 147 ? prev.tail : [];
        if (prev && row[2] > prev.last[2]) tail.push(prev.last);
        airReadings.set(id, {
          last: row,
          tail: tail.filter((q) => row[2] - q[2] <= 150).slice(-4),
        });
      }
      for (const id of airReadings.keys()) if (!present.has(id)) airReadings.delete(id);
      lastAirStamp = data.time;
    }
    airError = false;
  } catch {
    airError = true;
  } finally {
    loadingAir = false;
    updateSkyUI();
    queueRedraw();
    if (flightState.airMode === "live" && flightState.planesOn && !document.hidden)
      airTimer = setTimeout(pollAir, 60000);
  }
}
function drawSkyGround() {
  const img = metPictures["aire-region"];
  if (!img?.naturalWidth) return;
  const [left, bottom] = geoPoint(-104.12, 19.84),
    [right, top] = geoPoint(-102.52, 21.25);
  viewport.city.save();
  groundTransform(viewport.city);
  viewport.city.scale(1, -1);
  viewport.city.drawImage(img, left, -top, right - left, top - bottom);
  viewport.city.restore();
}
function drawAircraft() {
  airHits = [];
  if (!flightState.planesOn) return;
  const ctx = busLayer,
    z = viewport.camera.z;
  const states = activeAir();
  moveWithFlight(states);
  for (const f of states) {
    const [x, y] = flightPoint(f),
      [gx, gy] = cameraPoint(f.p);
    const size = clamp(35.5 * z, flightState.skyMode ? 48 : 16, 96);
    if (x < -size || x > viewport.width + size || y < -size || y > viewport.height + size) continue;
    const ax = Math.sin(f.bearing),
      ay = Math.cos(f.bearing),
      [dx, dy] = plane([ax, ay]);
    const [wx, wy] = plane([-ay, ax]);
    // Longitudinal and transverse axes both use the map projection, including the visible wing foreshortening.
    const sx = dx * size,
      sy = dy * size,
      tx = wx * size,
      ty = wy * size;
    const shape = (points, color, stroke) => {
      ctx.beginPath();
      points.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 0.016;
        ctx.stroke();
      }
    };
    const wing = [
      [0.15, 0.03],
      [-0.08, 0.49],
      [-0.15, 0.5],
      [-0.065, 0.075],
      [-0.18, 0.048],
      [-0.36, 0.048],
      [-0.44, 0.19],
      [-0.49, 0.19],
      [-0.45, 0.018],
      [-0.5, 0],
      [-0.45, -0.018],
      [-0.49, -0.19],
      [-0.44, -0.19],
      [-0.36, -0.048],
      [-0.18, -0.048],
      [-0.065, -0.075],
      [-0.15, -0.5],
      [-0.08, -0.49],
      [0.15, -0.03],
    ];
    const lift = gy - y;
    if ((flightState.skyMode || z < 0.22) && f.tail.length) {
      ctx.save();
      ctx.strokeStyle = "#fff2c89c";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      f.tail.forEach((p, i) => {
        const [u, v] = cameraPoint(p);
        if (i) ctx.lineTo(u, v - lift);
        else ctx.moveTo(u, v - lift);
      });
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.transform(sx, sy, tx, ty, gx + 3, gy + 2);
    shape(wing, "#29252130");
    ctx.restore();
    ctx.save();
    ctx.transform(sx, sy, tx, ty, x, y);
    shape(wing, "#dedbd2", "#48595b");
    for (const side of [-1, 1]) {
      ctx.fillStyle = "#697b7a";
      ctx.beginPath();
      ctx.ellipse(0.056, side * 0.23, 0.085, 0.033, 0, 0, Math.PI * 2);
      ctx.fill();
      shape(
        [
          [-0.09, side * 0.45],
          [-0.145, side * 0.49],
          [-0.14, side * 0.45],
        ],
        side === 1 ? "#ad594a" : "#527a61",
      );
    }
    ctx.beginPath();
    ctx.moveTo(0.52, 0);
    ctx.bezierCurveTo(0.48, -0.058, 0.29, -0.068, 0.12, -0.067);
    ctx.lineTo(-0.33, -0.054);
    ctx.quadraticCurveTo(-0.44, -0.044, -0.49, 0);
    ctx.quadraticCurveTo(-0.44, 0.043, -0.33, 0.054);
    ctx.lineTo(0.12, 0.067);
    ctx.bezierCurveTo(0.3, 0.068, 0.48, 0.052, 0.52, 0);
    ctx.fillStyle = "#f7f3df";
    ctx.fill();
    ctx.lineWidth = 0.017;
    ctx.strokeStyle = "#4a6267";
    ctx.stroke();
    shape(
      [
        [0.405, -0.045],
        [0.443, -0.025],
        [0.443, 0.025],
        [0.405, 0.045],
        [0.425, 0],
      ],
      "#314753",
    );
    const livery = f.call.startsWith("VIV")
      ? "#729358"
      : f.call.startsWith("VOI")
        ? "#8e569a"
        : f.call.startsWith("AMX")
          ? "#385e7b"
          : "#6b8490";
    shape(
      [
        [-0.17, 0],
        [-0.41, -0.019],
        [-0.49, -0.044],
        [-0.41, 0.017],
      ],
      livery,
    );
    ctx.restore();
    if (flightState.skyMode && size < 62) {
      ctx.font = '650 12px "DM Sans",sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#fffae7";
      ctx.strokeText(f.call, x + size * 0.41, y - 6);
      ctx.fillStyle = "#344341";
      ctx.fillText(f.call, x + size * 0.41, y - 6);
    }
    airHits.push({
      x,
      y,
      r: Math.max(10, size * 0.47),
      f,
    });
  }
}
function showAircraft(f) {
  const alt = Math.round((f.alt * 0.3048) / 10) * 10;
  showTip(
    f.call,
    [
      f.model,
      alt.toLocaleString("es-MX") + " m s. n. m.",
      (flightState.airMode === "archive" ? "Vuelo grabado" : "ADS-B") +
        " · " +
        new Date(f.stamp * 1000).toLocaleTimeString("es-MX", {
          timeZone: "America/Mexico_City",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
    ]
      .filter(Boolean)
      .join(" · "),
  );
}
function viewSky() {
  const fresh = !flightState.skyMode;
  closePanel();
  stopTour();
  updateSelection(null);
  if (fresh && flightState.airMode === "archive") selectArchive(archiveIndex);
  flightState.skyMode = true;
  flightState.planesOn = true;
  transitState.networkWide = true;
  transitState.chosenGroup = null;
  document.querySelector("#plane-layer").setAttribute("aria-pressed", "true");
  viewport.zoomMin = Math.min(viewport.zoomMin, 0.012);
  const states = activeAir(),
    p =
      flightState.airMode === "archive"
        ? states.find((s) => s.call === airArchive[archiveIndex].call)?.p || metroOrigin
        : geoPoint(-103.328, 20.585);
  const [x, y] = plane(p);
  glide({
    x,
    y: y - 320,
    z:
      flightState.airMode === "archive"
        ? clamp(viewport.width / 14200, 0.04, 0.13)
        : clamp(Math.min(viewport.width / 85000, viewport.height / 54000), 0.012, 0.04),
  });
  tip.hidden = true;
  updateSkyUI();
  if (flightState.airMode === "live") pollAir();
}
function drawSkyLabels() {
  if (viewport.camera.z > 0.24) return;
  viewport.city.save();
  for (const [lon, lat, label] of [
    [-103.347, 20.677, "Guadalajara"],
    [-103.312, 20.522, "Aeropuerto GDL"],
    [-103.199, 20.275, "Lago de Chapala"],
  ]) {
    const [x, y] = cameraPoint(geoPoint(lon, lat));
    if (x < 12 || y < 55 || x > viewport.width - 32 || y > viewport.height - 20) continue;
    viewport.city.font = "italic 500 " + (viewport.width < 550 ? 14 : 17) + 'px "Cormorant Garamond",serif';
    viewport.city.textBaseline = "middle";
    viewport.city.lineWidth = 3;
    viewport.city.strokeStyle = "#f6f0de";
    viewport.city.strokeText(label, x + 7, y + 8);
    viewport.city.fillStyle = "#423b32";
    viewport.city.fillText(label, x + 7, y + 8);
    viewport.city.beginPath();
    viewport.city.arc(x, y, 2, 0, Math.PI * 2);
    viewport.city.fill();
  }
  viewport.city.restore();
}
let flightPanAt = 0;
function followFlight(f) {
  if (!f) return;
  const near = length(f.p, metroOrigin) < regionRadius;
  closePanel();
  stopTour();
  updateSelection(null);
  flightState.skyMode = true;
  transitState.networkWide = true;
  flightState.planesOn = true;
  document.querySelector("#plane-layer").setAttribute("aria-pressed", "true");
  if (flightState.airMode === "live") pollAir();
  flightState.trackedFlight = f.call;
  viewport.zoomMin = Math.min(viewport.zoomMin, 0.012);
  flightPanAt = 0;
  const [x, y] = plane(f.p);
  glide({
    x,
    y: y - 110,
    z: near ? (viewport.width < 600 ? 0.27 : 0.35) : clamp(viewport.width / 11000, 0.045, 0.14),
  });
  showAircraft(f);
  updateSkyUI();
}
function followNearby() {
  const s = activeAir();
  const choice = s.sort((a, b) => length(a.p, metroOrigin) - length(b.p, metroOrigin))[0];
  if (choice) followFlight(choice);
  else viewSky();
}
function moveWithFlight(states) {
  if (!flightState.trackedFlight || !flightState.skyMode || viewport.moving) return;
  const f = states.find((f) => f.call === flightState.trackedFlight);
  if (!f) {
    flightState.trackedFlight = null;
    return;
  }
  const now = performance.now();
  if (now - flightPanAt < 100) return;
  flightPanAt = now;
  const [x, y] = plane(f.p);
  const v = y - Math.min(120, 35 / viewport.camera.z);
  if (Math.hypot(viewport.camera.x - x, viewport.camera.y - v) * viewport.camera.z < 1) return;
  viewport.camera.x = x;
  viewport.camera.y = v;
  queueRedraw();
}

export function initFlightState(liveFlights) {
  airArchive = scene.airArchive;
  localRelay = liveFlights && /^https?:$/.test(location.protocol);
  flightState.skyMode = false;
  flightState.planesOn = true;
  flightState.airMode = localRelay ? "live" : "archive";
  flightState.archiveStart = 0;
  flightState.archiveElapsed = 0;
  airReadings = new Map();

  flightState.trackedFlight = null;
}

export {
  airArchive,
  airHits,
  airTimer,
  archiveIndex,
  archiveTime,
  drawAircraft,
  drawSkyGround,
  drawSkyLabels,
  flightState,
  followFlight,
  followNearby,
  localRelay,
  pollAir,
  selectArchive,
  updateSkyUI,
  viewSky,
};
