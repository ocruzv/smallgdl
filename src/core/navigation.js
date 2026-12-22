import { clearDistrict } from "../places/districts.js";
import {
  busCanvas,
  clamp,
  frame,
  length,
  lerp,
  mapInput,
  motion,
  plane,
  rise,
  scene,
  tilt,
  tip,
  viewport,
  zoomMax,
} from "./viewport.js";
import { icon, labelLayer, labels } from "../ui/map-labels.js";
import {
  arrivalOverview,
  centerDepth,
  highEnoughToSee,
  illustration,
  metPictures,
  metU,
  metV,
  metro,
  metropolitanOverview,
  outlineBounds,
  centreImage,
  tileState,
} from "../tiles/metropolis.js";
import {
  networkFloor,
  projectedBounds,
  showUnit,
  transitGroups,
  transitHits,
  transitState,
} from "../mobility/transit.js";
import { redraw } from "../render/frame.js";
import { arrivalState } from "./arrival.js";
import { airHits, flightState, followFlight, updateSkyUI } from "../sky/flights.js";
import { civicClick, civicState, sitesById, visitCivicSite } from "../places/civic.js";
import { platformState } from "../mobility/platforms.js";
import { closePanel, enterCity, stopTour } from "../ui/explorer.js";
import { places } from "../places/catalog.js";
import { viewLazaroCardenas } from "../places/venues.js";
import { placeLinks } from "../places/overlays.js";
import { landmarkModels } from "../render/geometry.js";
import { clockState, syncPlay } from "../mobility/animation.js";
import { focusTraffic, showTrafficTip } from "../ui/traffic-panel.js";
import { trafficHit } from "../mobility/traffic.js";
import { addPlaceActions, clearStory, interact, positionBells } from "../ui/stories.js";
import { carriageDistance, carriageRoutes, streetPoint } from "../mobility/road-vehicles.js";
import { atlasLandmarks } from "../render/panorama.js";

let scenePaintTime = -1;
let paintedView = null;
let gestureTimer = 0;
let gestureBackdrop = null;
let backdropView = null;
function projectFrom(view) {
  const ratio = viewport.camera.z / view.z,
    x = (view.x - viewport.camera.x) * viewport.camera.z,
    y = (view.y - viewport.camera.y) * viewport.camera.z;
  return "translate3d(" + x + "px," + y + "px,0) scale(" + ratio + ")";
}
function clearGesture() {
  if (!backdropView) return;
  for (const layer of [viewport.cityCanvas, busCanvas, labelLayer]) layer.style.removeProperty("transform");
  gestureBackdrop.hidden = true;
  backdropView = null;
}
function finishGesture() {
  clearTimeout(gestureTimer);
  gestureTimer = 0;
  if (backdropView) queueRedraw();
}
function gestureBackground() {
  if (!gestureBackdrop) {
    gestureBackdrop = document.createElement("canvas");
    gestureBackdrop.setAttribute("aria-hidden", "true");
    gestureBackdrop.style.cssText = "position:absolute;inset:-25%;width:150%;height:150%;pointer-events:none";
    viewport.cityCanvas.before(gestureBackdrop);
  }
  backdropView = {
    ...viewport.camera,
  };
  gestureBackdrop.hidden = false;
  const w = viewport.width * 1.5,
    h = viewport.height * 1.5;
  gestureBackdrop.width = Math.ceil(w / 3);
  gestureBackdrop.height = Math.ceil(h / 3);
  const ctx = gestureBackdrop.getContext("2d");
  ctx.scale(gestureBackdrop.width / w, gestureBackdrop.height / h);
  ctx.fillStyle = "#e8e0ce";
  ctx.fillRect(0, 0, w, h);
  ctx.translate(w / 2 - viewport.camera.x * viewport.camera.z, h / 2 - viewport.camera.y * viewport.camera.z);
  ctx.scale(viewport.camera.z, viewport.camera.z);
  const region = metropolitanOverview.naturalWidth ? metropolitanOverview : arrivalOverview;
  if (region.naturalWidth) ctx.drawImage(region, -10680, -6730, 5368 / 0.256, 3540 / 0.256);
  const centre = centreImage();
  if (centre.naturalWidth)
    ctx.drawImage(centre, illustration.left, illustration.top, illustration.width, illustration.height);
}
function previewGesture() {
  if (!paintedView || transitState.networkWide || viewport.moving || !viewport.width) return false;
  const ratio = viewport.camera.z / paintedView.z,
    dx = (viewport.camera.x - paintedView.x) * viewport.camera.z,
    dy = (viewport.camera.y - paintedView.y) * viewport.camera.z;
  if (
    ratio < 0.85 ||
    ratio > 1.18 ||
    Math.abs(dx) > viewport.width * 0.14 ||
    Math.abs(dy) > viewport.height * 0.14
  )
    return false;
  if (!backdropView) gestureBackground();
  gestureBackdrop.style.transform = projectFrom(backdropView);
  const transform = projectFrom(paintedView);
  for (const layer of [viewport.cityCanvas, busCanvas, labelLayer]) layer.style.transform = transform;
  // Reproject the tower buttons so their touch targets stay the same size during zoom.
  positionBells();
  return true;
}
function interacting() {
  clearTimeout(gestureTimer);
  gestureTimer = setTimeout(finishGesture, 100);
}
export const background = { refresh: null };
function queueRedraw() {
  if (background.refresh) return background.refresh();
  if (!viewport.staticFrame)
    viewport.staticFrame = requestAnimationFrame((now) => {
      viewport.staticFrame = 0;
      if (gestureTimer && previewGesture()) return;
      clearGesture();
      redraw();
      scenePaintTime = now;
      paintedView = {
        ...viewport.camera,
      };
    });
}
function stopCamera() {
  arrivalState.arrivalFlight = false;
  arrivalState.arrivalHaze = 0;
  viewport.fastTransit = false;
  if (viewport.moving) cancelAnimationFrame(viewport.moving);
  viewport.moving = null;
}
function glide(target) {
  stopCamera();
  if (motion.matches) {
    viewport.camera = {
      ...target,
    };
    queueRedraw();
    return;
  }
  const from = {
    ...viewport.camera,
  };
  viewport.fastTransit = Math.hypot(target.x - from.x, target.y - from.y) > 1400;
  const started = performance.now();
  const move = (now) => {
    const t = clamp((now - started) / 490, 0, 1);
    const pct = 1 - Math.pow(1 - t, 3);
    viewport.camera = {
      x: lerp(from.x, target.x, pct),
      y: lerp(from.y, target.y, pct),
      z: lerp(from.z, target.z, pct),
    };
    queueRedraw();
    viewport.moving = t < 1 ? requestAnimationFrame(move) : null;
    if (!viewport.moving) viewport.fastTransit = false;
  };
  viewport.moving = requestAnimationFrame(move);
}
function zoomAt(factor, x = viewport.width / 2, y = viewport.height / 2) {
  stopCamera();
  trackedCarriage = null;
  const next = clamp(viewport.camera.z * factor, viewport.zoomMin, zoomMax);
  const f = 1 / viewport.camera.z - 1 / next;
  viewport.camera = {
    x: viewport.camera.x + (x - viewport.width / 2) * f,
    y: viewport.camera.y + (y - viewport.height / 2) * f,
    z: next,
  };
  limitPan();
  queueRedraw();
}
function limitPan() {
  if (flightState.skyMode) {
    viewport.camera.x = clamp(viewport.camera.x, -90000, 90000);
    viewport.camera.y = clamp(viewport.camera.y, -58000, 58000);
    return;
  }
  if (transitState.networkWide) {
    viewport.camera.x = clamp(viewport.camera.x, projectedBounds[0] - 600, projectedBounds[2] + 600);
    viewport.camera.y = clamp(viewport.camera.y, projectedBounds[1] - 600, projectedBounds[3] + 600);
    return;
  }
  const dx = viewport.camera.x - metU,
    dy = (viewport.camera.y - metV) / tilt,
    dist = Math.hypot(dx, dy);
  const limit = scene.panRadius || 23000;
  if (dist > limit) {
    viewport.camera.x = metU + (dx * limit) / dist;
    viewport.camera.y = metV + (dy * limit * tilt) / dist;
  }
}
function showTip(title, detail) {
  const heading = document.createElement("strong"),
    note = document.createElement("span");
  heading.textContent = title;
  note.textContent = detail;
  const x = document.createElement("button");
  x.type = "button";
  x.className = "tip-close";
  x.setAttribute("aria-label", "Cerrar ficha");
  x.innerHTML = icon("x");
  x.onclick = () => {
    tip.hidden = true;
    updateSelection(null);
    queueRedraw();
  };
  tip.replaceChildren(heading, note, x);
  tip.hidden = false;
  if (places[viewport.selected]?.name === title) addPlaceActions(viewport.selected);
}
function updateSelection(key) {
  clearStory();
  viewport.selected = key;
  civicState.civicFocus = null;
  civicState.stationFocus = null;
  clearDistrict();
  platformState.boardingFocus = null;
  platformState.boardingRun = null;
  flightState.trackedFlight = null;
  if (flightState.skyMode) {
    flightState.skyMode = false;
    updateSkyUI();
  }
  document.getElementById("place-picker").value = key || "";
  trackedCarriage = null;
  for (const btn of document.querySelectorAll("[data-place]"))
    btn.setAttribute("aria-pressed", String(btn.dataset.place === key));
}
function focusPlace(key) {
  if (key?.startsWith("rec:")) {
    visitCivicSite(sitesById.get(key.slice(4)));
    return;
  }
  enterCity();
  updateSelection(key);
  const place = places[key];
  if (key === "lazaro-cardenas") {
    viewLazaroCardenas();
    return;
  }
  if (place.terrainRadius) {
    const [x, y] = plane(place.point),
      r = place.terrainRadius;
    glide({
      x,
      y: y + Math.min(95, r * 0.06),
      z: clamp(Math.min((viewport.width * 0.87) / (r * 2), (viewport.height * 0.76) / (r * 1.38)), 0.092, 0.69),
    });
    showTip(place.name, place.note);
    return;
  }
  if (place.neighborhood) {
    const [u, v, w, h] = place.rect;
    const z = clamp(Math.max(viewport.width / w, viewport.height / h) * 1.2, 0.85, zoomMax);
    glide({
      x: u + w / 2,
      y: v + h / 2,
      z,
    });
    showTip(place.name, place.note);
    return;
  }
  if (place.regional && !place.ring?.length && !metro.plates[key]) {
    const [x, y] = plane(place.point);
    glide({ x, y, z: clamp(2.5, viewport.zoomMin, zoomMax) });
    showTip(place.name, [place.zone, place.note].filter(Boolean).join(" · "));
    placeLinks(key);
    return;
  }
  if (place.regional) {
    const box = outlineBounds((place.sectors?.flat() || place.ring || [place.point]).map((p) => plane(p))),
      pt = plane(place.point);
    const art = metro.plates[key];
    const center =
      key === "glorieta-estampida"
        ? [pt[0], pt[1] - place.height * 0.35]
        : art
          ? [art[0] + art[2] / 2, art[1] + art[3] / 2]
          : place.fitGrounds
            ? [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]
            : [pt[0], pt[1] - place.height * 0.33];
    const rw = art ? art[2] : box[2] - box[0],
      rh = art ? art[3] : box[3] - box[1] + place.height * rise;
    const z =
      key === "glorieta-piramide-del-sol"
        ? clamp(viewport.width / 71, 2.8, zoomMax)
        : key === "glorieta-estampida"
          ? clamp(viewport.width / 115, 2.65, 6.5)
          : place.campus || place.fitGrounds
            ? clamp(
                Math.min((viewport.width * 0.83) / (rw + 16), (viewport.height * 0.69) / (rh + 20)),
                viewport.zoomMin,
                3.2,
              )
            : clamp(
                Math.min((viewport.width * 0.51) / (rw + 16), (viewport.height * 0.57) / (rh + 20)),
                0.92,
                4.0,
              );
    glide({
      x: center[0],
      y: center[1],
      z,
    });
    showTip(place.name, place.zone + " · " + place.note);
    placeLinks(key);
    return;
  }
  const model = landmarkModels.get(key);
  const [left, top, right, bottom] = model.axisBounds;
  const z = clamp(
    Math.min(
      (viewport.width * 0.64) / (right - left + 20),
      (viewport.height * 0.64) / (bottom - top + place.height * rise),
    ),
    viewport.home.z * 1.32,
    3.9,
  );
  glide({
    x: (left + right) / 2,
    y: (top + bottom) / 2 - place.height * rise * 0.45,
    z,
  });
  showTip(place.name, place.note);
}
function reset() {
  stopTour();
  closePanel();
  enterCity();
  tip.hidden = true;
  updateSelection(null);
  glide(viewport.home);
}
function resize() {
  const { width: w, height: h } = frame.getBoundingClientRect();
  if (viewport.width === w && viewport.height === h) return;
  finishGesture();
  paintedView = null;
  const wasHome =
    !viewport.width ||
    Math.abs(viewport.camera.x - viewport.home.x) +
      Math.abs(viewport.camera.y - viewport.home.y) +
      Math.abs(viewport.camera.z - viewport.home.z) <
      0.01;
  viewport.width = w;
  viewport.height = h;
  viewport.dpr = Math.min(devicePixelRatio || 1, 2);
  viewport.actorDpr = Math.min(
    viewport.dpr,
    1.5,
    Math.max(1, Math.sqrt(2500000 / (viewport.width * viewport.height))),
  );
  for (const c of [viewport.cityCanvas, busCanvas]) {
    const scale = c === viewport.cityCanvas ? viewport.dpr : viewport.actorDpr;
    c.width = Math.round(scale * viewport.width);
    c.height = Math.round(scale * viewport.height);
  }
  const portrait = viewport.width < 650;
  viewport.home = portrait
    ? {
        x: -250,
        y: 105,
        z: clamp(viewport.width / 235, 1.45, 2.3),
      }
    : {
        x: -170,
        y: 85,
        z: clamp(Math.min(viewport.width / 730, viewport.height / 430), 1.15, 2.5),
      };
  viewport.zoomMin = transitState.networkWide
    ? Math.min(viewport.width / 21600, viewport.height / 14800, networkFloor())
    : Math.min(viewport.width / 21600, viewport.height / 14800);
  stopCamera();
  if (wasHome)
    viewport.camera = {
      ...viewport.home,
    };
  else {
    viewport.camera.z = clamp(viewport.camera.z, viewport.zoomMin, zoomMax);
    limitPan();
  }
  queueRedraw();
}
let pointers;
let dragged = false;
const pointerPoint = (e) => [e.clientX, e.clientY];
function pointerEnd(e) {
  if (!pointers.delete(e.pointerId) || pointers.size) return;
  mapInput.classList.remove("dragging");
  finishGesture();
  if (dragged || e.type === "pointercancel") return;
  const r = frame.getBoundingClientRect();
  const mx = e.clientX - r.left,
    my = e.clientY - r.top;
  if (interact(mx, my)) return;
  if (viewport.plate) {
    updateSelection(null);
    tip.hidden = true;
    queueRedraw();
    return;
  }
  const air = airHits.findLast((o) => Math.hypot(o.x - mx, o.y - my) < o.r);
  if (air) {
    followFlight(air.f);
    return;
  }
  const unit = transitHits.findLast(
    (v) => Math.hypot(v.x - mx, v.y - my) < Math.max(6, Math.min(14, 3 * viewport.camera.z)),
  );
  if (unit) {
    updateSelection(null);
    showUnit(unit);
    return;
  }
  if (civicClick(mx, my)) return;
  const marker = transitState.stationHits.findLast((v) =>
    v.box
      ? mx >= v.box[0] && my >= v.box[1] && mx <= v.box[2] && my <= v.box[3]
      : Math.hypot(v.x - mx, v.y - my) < 6,
  );
  if (marker) {
    updateSelection(null);
    showTip(
      marker.s.name,
      [...marker.s.groups].map((k) => (k.startsWith("L") ? "Mi Tren " + k : transitGroups[k].name)).join(" · "),
    );
    return;
  }
  const found = clockState.drawnBuses.find(
    (b) => Math.hypot(b.x - e.clientX + r.left, b.y - e.clientY + r.top) < 15,
  );
  updateSelection(null);
  const vehicle = tileState.movingHits.findLast(
    (b) => Math.hypot(b.x - e.clientX + r.left, b.y - e.clientY + r.top) < Math.max(7, 3 * viewport.camera.z),
  );
  if (vehicle?.traffic && !found) showTrafficTip(vehicle.traffic);
  else if (vehicle && !found)
    showTip(
      vehicle.kind === "calandria" ? "Calandria eléctrica" : "Automóvil",
      vehicle.kind === "calandria" ? "Centro Histórico" : "Tránsito local",
    );
  else if (found)
    showTip("Mi Macro Calzada", "MC-T01 · Hacia " + (found.direction === "1" ? "Mirador" : "Las Juntas"));
  else {
    const incident = trafficHit(e.clientX - r.left, e.clientY - r.top);
    if (incident) {
      if (viewport.camera.z < 0.55) focusTraffic(incident);
      else showTrafficTip(incident);
    } else tip.hidden = true;
  }
}
let trackedCarriage = null;
export function resumeCarriage(key) {
  if (!/^\d+,\d+$/.test(key)) return;
  const [i, j] = key.split(",").map(Number);
  if (!carriageRoutes[i] || j >= (i === 0 ? 5 : 2)) return;
  trackedCarriage = { i, j };
  showTip("Calandria eléctrica", "Centro Histórico");
}
export function followCarriage() {
  if (!trackedCarriage || trackedCarriage.pending || viewport.moving || gestureTimer) return;
  const { i, j } = trackedCarriage,
    tr = carriageRoutes[i];
  const [x, y] = plane(streetPoint(tr, carriageDistance(tr, i, j)).p);
  // Reuse the static frame between small movements of the carriage.
  if (Math.hypot(x - viewport.camera.x, y - 7 - viewport.camera.y) * viewport.camera.z < 2.5) return;
  viewport.camera.x = x;
  viewport.camera.y = y - 7;
  queueRedraw();
}
function bringMapIntoView() {
  if (matchMedia("(max-width:720px)").matches)
    frame.scrollIntoView({
      block: "center",
      behavior: motion.matches ? "instant" : "smooth",
    });
}

export function initNavigationState() {
  for (const b of document.querySelectorAll(".waypoint")) {
    b.addEventListener("click", () => {
      focusPlace(b.dataset.place);
      if (matchMedia("(max-width: 720px)").matches) {
        frame.scrollIntoView({
          block: "center",
          behavior: motion.matches ? "instant" : "smooth",
        });
      }
    });
  }
  document.querySelector("#zoom-in").addEventListener("click", () => zoomAt(1.26));
  document.querySelector("#zoom-out").addEventListener("click", () => zoomAt(1 / 1.26));
  document.querySelector("#fit").addEventListener("click", reset);
  document.querySelector("#names").addEventListener("click", (event) => {
    labelLayer.hidden = !labelLayer.hidden;
    const control = event.currentTarget;
    control.setAttribute("aria-pressed", String(!labelLayer.hidden));
    const text = labelLayer.hidden ? "Mostrar nombres del mapa" : "Ocultar nombres del mapa";
    control.setAttribute("aria-label", text);
    control.title = text;
    queueRedraw();
  });
  document.querySelector("#play").addEventListener("click", () => {
    clockState.playing = !clockState.playing;
    syncPlay();
  });
  document.querySelector("#speed").addEventListener("click", (event) => {
    clockState.multiplier = clockState.multiplier === 1 ? 2 : 1;
    const badge = clockState.multiplier + "×";
    event.currentTarget.textContent = badge;
    event.currentTarget.setAttribute("aria-label", "Velocidad " + badge + ". Pulsa para cambiar");
  });
  motion.addEventListener("change", (event) => {
    if (event.matches) {
      clockState.playing = false;
      syncPlay();
    }
  });
  mapInput.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const r = frame.getBoundingClientRect();
      interacting();
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? viewport.height : 1);
      zoomAt(Math.exp(clamp(-delta * 0.0018, -0.52, 0.52)), e.clientX - r.left, e.clientY - r.top);
    },
    {
      passive: false,
    },
  );
  mapInput.addEventListener("dblclick", (e) => {
    const r = frame.getBoundingClientRect();
    zoomAt(1.35, e.clientX - r.left, e.clientY - r.top);
  });
  mapInput.addEventListener("keydown", (e) => {
    const pan = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    if (e.key in pan) {
      stopCamera();
      trackedCarriage = null;
      const [dx, dy] = pan[e.key];
      viewport.camera.x += (dx * 70) / viewport.camera.z;
      viewport.camera.y += (dy * 70) / viewport.camera.z;
      limitPan();
      queueRedraw();
    } else if (e.key === "+" || e.key === "=") zoomAt(1.26);
    else if (e.key === "-") zoomAt(1 / 1.26);
    else if (e.key === "0") reset();
    else if (e.key === "Escape") {
      tip.hidden = true;
      updateSelection(null);
    } else return;
    queueRedraw();
    e.preventDefault();
  });
  pointers = new Map();
  mapInput.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    stopCamera();
    trackedCarriage = null;
    dragged = pointers.size > 0;
    pointers.set(e.pointerId, pointerPoint(e));
    mapInput.setPointerCapture(e.pointerId);
    mapInput.classList.add("dragging");
  });
  mapInput.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    interacting();
    const previous = pointers.get(e.pointerId),
      next = pointerPoint(e);
    const dx = next[0] - previous[0],
      dy = next[1] - previous[1];
    if (!dragged && Math.hypot(dx, dy) < 4) return;
    dragged = true;
    pointers.set(e.pointerId, next);
    const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const before = length(previous, other),
        after = length(next, other);
      const r = frame.getBoundingClientRect();
      if (before > 3)
        zoomAt(after / before, (next[0] + other[0]) / 2 - r.left, (next[1] + other[1]) / 2 - r.top);
    }
    viewport.camera.x -= dx / viewport.camera.z / (other ? 2 : 1);
    viewport.camera.y -= dy / viewport.camera.z / (other ? 2 : 1);
    limitPan();
    queueRedraw();
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    mapInput.addEventListener(event, pointerEnd);
  document.querySelector("#region-fit").addEventListener("click", () => {
    tip.hidden = true;
    updateSelection(null);
    glide({
      x: metU,
      y: metV,
      z: viewport.zoomMin,
    });
    bringMapIntoView();
  });
  document.querySelector("#place-picker").addEventListener("change", (e) => {
    if (e.target.value) {
      focusPlace(e.target.value);
      bringMapIntoView();
    }
  });
  document.querySelector("#carriage-view").addEventListener("click", async () => {
    updateSelection(null);
    const request = (trackedCarriage = { pending: true });
    await Promise.allSettled([
      metPictures["calandria-frente"].decode(),
      metPictures["calandria-espalda"].decode(),
    ]);
    if (trackedCarriage !== request) return;
    const anchor = scene.landmarks.cathedral,
      options = [];
    carriageRoutes.forEach((tr, i) => {
      const n = i === 0 ? 5 : 2;
      for (let j = 0; j < n; j++) {
        const distance = carriageDistance(tr, i, j),
          p = streetPoint(tr, distance).p;
        const samples = [0, 3, 8, 14].map((d) => streetPoint(tr, (distance + d) % tr.total).p);
        for (const sample of samples) highEnoughToSee(sample, 3.6);
        options.push({ p, i, j, samples });
      }
    });
    await centerDepth.ready();
    if (trackedCarriage !== request) return;
    for (const opt of options) {
      const clear = opt.samples.filter((pt) => highEnoughToSee(pt, 3.6)).length;
      opt.d = length(opt.p, anchor) + (4 - clear) * 850 + (highEnoughToSee(opt.p, 3.6) ? 0 : 1500);
    }
    const v = options.sort((a, b) => a.d - b.d)[0];
    trackedCarriage = {
      i: v.i,
      j: v.j,
    };
    const [x, y] = plane(v.p);
    glide({
      x,
      y: y - 7,
      z: viewport.width < 550 ? 3.8 : 4.5,
    });
    showTip("Calandria eléctrica", "Centro Histórico");
    bringMapIntoView();
  });
  for (const btn of document.querySelectorAll(".neighborhood-card"))
    btn.addEventListener("click", () => {
      focusPlace(btn.dataset.place);
      bringMapIntoView();
    });
  for (const entry of labels) {
    const key = entry.key;
    if (atlasLandmarks[key] || scene.neighborhoods[key])
      entry.button.dataset.area = atlasLandmarks[key]?.[0] || scene.neighborhoods[key].name;
  }
}

export {
  bringMapIntoView,
  focusPlace,
  gestureTimer,
  glide,
  limitPan,
  queueRedraw,
  reset,
  resize,
  scenePaintTime,
  showTip,
  stopCamera,
  trackedCarriage,
  updateSelection,
};
