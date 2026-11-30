import { clamp, plane, rise, scene, tip, viewport } from "../core/viewport.js";
import {
  inRing,
  inversePlane,
  metPictures,
  metro,
  outlineBounds,
  pointsAt,
  visibleBox,
} from "../tiles/metropolis.js";
import { areaOnScreen } from "../render/architecture.js";
import { cameraPoint, path, screenTransform } from "../render/geometry.js";
import { focusPlace, glide, showTip, updateSelection } from "../core/navigation.js";
import { terrainPickV } from "../terrain/surface.js";
import { overlapsView } from "./civic.js";
import { enterCity } from "../ui/explorer.js";

let universityPlaces;
function universityImage(key) {
  const thumb = metPictures["udg-mini-" + key];
  if (!thumb) return metPictures[key];
  const rect = metro.plates[key];
  if (Math.max(rect[2], rect[3]) * viewport.camera.z * viewport.dpr <= 360) return thumb;
  const full = metPictures[key];
  return full.naturalWidth ? full : thumb;
}
function placeInView(key, p) {
  if (!metro.plates[key] || (!p.university && !p.mappedVenue)) return areaOnScreen(p.point, 240);
  const [u, v, w, h] = metro.plates[key],
    halfW = viewport.width / (2 * viewport.camera.z),
    halfH = viewport.height / (2 * viewport.camera.z);
  return (
    u + w >= viewport.camera.x - halfW &&
    u <= viewport.camera.x + halfW &&
    v + h >= viewport.camera.y - halfH &&
    v <= viewport.camera.y + halfH
  );
}
function inUniversityBounds(p, b) {
  return p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];
}
function insideVenueGround(point, place) {
  return place.sectors ? place.sectors.some((ring) => inRing(...point, ring)) : inRing(...point, place.ring);
}
function replacedByLandmark(key, place, p, building) {
  if (!place.ring || (place.contributed && !metro.plates[key])) return false;
  if (!place.university && !place.mappedVenue)
    return (
      key !== "basilica" &&
      key !== "expiatorio" &&
      Math.abs(p[0] - place.point[0]) < 160 &&
      Math.abs(p[1] - place.point[1]) < 160 &&
      inRing(...p, place.ring)
    );
  if (!inUniversityBounds(p, place.bounds) || !universityImage(key)?.naturalWidth) return false;
  if (
    building &&
    place.keepBuildingsAt?.some(
      (anchor) => inUniversityBounds(anchor, building.b) && inRing(...anchor, building.rings[0]),
    )
  )
    return false;
  if (!place.footprints) return insideVenueGround(p, place);
  return place.footprints.some(
    ([box, outer, ...holes]) =>
      inUniversityBounds(p, box) && inRing(...p, outer) && !holes.some((h) => inRing(...p, h)),
  );
}
let landmarkHitMasks;
function landmarkPaintAt(key, u, v) {
  if (!metro.plates[key]) return false;
  const [l, t, w, h] = metro.plates[key],
    s = (u - l) / w,
    d = (v - t) / h;
  if (s < 0 || d < 0 || s >= 1 || d >= 1) return false;
  if (!landmarkHitMasks.has(key)) {
    const img = universityImage(key);
    if (!img?.naturalWidth) return false;
    const layer = document.createElement("canvas");
    layer.width = Math.max(1, Math.round((192 * w) / Math.max(w, h)));
    layer.height = Math.max(1, Math.round((192 * h) / Math.max(w, h)));
    const ctx = layer.getContext("2d");
    ctx.drawImage(img, 0, 0, layer.width, layer.height);
    landmarkHitMasks.set(key, ctx.getImageData(0, 0, layer.width, layer.height));
  }
  const mask = landmarkHitMasks.get(key);
  return mask.data[(Math.floor(d * mask.height) * mask.width + Math.floor(s * mask.width)) * 4 + 3] > 100;
}
function visitUniversityAt(mx, my) {
  if (viewport.selected === "ciudad-del-sol" && viewport.camera.z < 0.7) {
    for (const [key, place] of universityPlaces) {
      if (!place.roundabout) continue;
      const [x, y] = cameraPoint(place.point);
      if (Math.hypot(mx - x, my - y) < 10) {
        focusPlace(key);
        return true;
      }
    }
  }
  if (viewport.camera.z < 0.24) return false;
  const u = viewport.camera.x + (mx - viewport.width / 2) / viewport.camera.z,
    v = terrainPickV(u, viewport.camera.y + (my - viewport.height / 2) / viewport.camera.z);
  for (const [key, p] of universityPlaces) {
    if (p.pickPaint) {
      if (landmarkPaintAt(key, u, v)) {
        focusPlace(key);
        return true;
      }
      continue;
    }
    const heights = p.campus || p.fitGrounds ? [0] : [p.top * 0.65, 0];
    for (const height of heights) {
      const xy = inversePlane(u, v + height * rise);
      if (inUniversityBounds(xy, p.bounds) && insideVenueGround(xy, p)) {
        focusPlace(key);
        return true;
      }
    }
  }
  return false;
}

// Discard through traffic in pedestrian precincts when a route is first loaded.
// Split crossing lines at their actual entry/exit, even when both endpoints are outside.
let trafficPrecincts;
function publicStreetRuns(points) {
  if (points.length < 2) return [];
  const bounds = outlineBounds(points);
  const candidates = trafficPrecincts.filter((p) => overlapsView(p.bounds, bounds));
  if (!candidates.length) return [points];
  const runs = [];
  let current = null;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      dx = b[0] - a[0],
      dy = b[1] - a[1];
    if (!dx && !dy) continue;
    const box = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
    const near = candidates.filter((p) => overlapsView(p.bounds, box));
    const cuts = [0, 1];
    for (const p of near) {
      const ring = p.ring;
      for (let j = 0, k = ring.length - 1; j < ring.length; k = j++) {
        const c = ring[k],
          e = ring[j],
          ex = e[0] - c[0],
          ey = e[1] - c[1];
        const denom = dx * ey - dy * ex;
        if (Math.abs(denom) < 1e-9) continue;
        const rx = c[0] - a[0],
          ry = c[1] - a[1];
        const t = (rx * ey - ry * ex) / denom,
          u = (rx * dy - ry * dx) / denom;
        if (t > 0 && t < 1 && u >= 0 && u <= 1) cuts.push(t);
      }
    }
    cuts.sort((a, b) => a - b);
    const at = (t) => (t === 0 ? a : t === 1 ? b : [a[0] + t * dx, a[1] + t * dy]);
    for (let j = 1; j < cuts.length; j++) {
      const t0 = cuts[j - 1],
        t1 = cuts[j];
      if (t1 - t0 < 1e-9) continue;
      const sample = at((t0 + t1) / 2);
      if (near.some((p) => inRing(...sample, p.ring))) {
        current = null;
        continue;
      }
      if (!current) {
        current = [at(t0)];
        runs.push(current);
      }
      current.push(at(t1));
    }
  }
  return runs;
}
let corridorPaths;
function drawLazaroCardenas() {
  const z = viewport.camera.z,
    selectedRoad = viewport.selected === "lazaro-cardenas";
  if (z > 0.5 && !selectedRoad) return;
  const box = visibleBox(20),
    visible = corridorPaths.filter((track) => overlapsView(track.bounds, box));
  if (!visible.length) return;
  viewport.city.save();
  screenTransform(viewport.city);
  viewport.city.lineJoin = "round";
  viewport.city.lineCap = "round";
  const geometry = new Path2D();
  for (const { points } of visible) {
    const [a, ...rest] = points;
    geometry.moveTo(...cameraPoint(a));
    for (const b of rest) geometry.lineTo(...cameraPoint(b));
  }
  if (selectedRoad) {
    viewport.city.strokeStyle = "#fff0c8";
    viewport.city.lineWidth = Math.max(5.6, z * 3.8);
    viewport.city.stroke(geometry);
  }
  viewport.city.lineWidth = Math.max(selectedRoad ? 3.0 : 1.2, z * 1.9);
  viewport.city.strokeStyle = selectedRoad ? "#99432d" : "#9e774b9e";
  viewport.city.stroke(geometry);
  if (selectedRoad && z < 0.5) {
    for (const stop of scene.calzada.stops) {
      const [x, y] = cameraPoint(stop.point);
      viewport.city.beginPath();
      viewport.city.arc(x, y, 3.2, 0, Math.PI * 2);
      viewport.city.fillStyle = "#fff4d6";
      viewport.city.fill();
      viewport.city.strokeStyle = "#783d29";
      viewport.city.lineWidth = 1.5;
      viewport.city.stroke();
    }
  }
  viewport.city.restore();
}
function viewLazaroCardenas(index = -1) {
  const stops = scene.calzada.stops;
  enterCity();
  updateSelection("lazaro-cardenas");
  if (index < 0) {
    const [l, t, r, b] = outlineBounds(corridorPaths.flatMap((path) => path.points.map((p) => plane(p))));
    glide({
      x: (l + r) / 2,
      y: (t + b) / 2,
      z: clamp(
        Math.min((viewport.width * 0.86) / (r - l), (viewport.height * 0.7) / (b - t)),
        viewport.zoomMin,
        1,
      ),
    });
    showTip(
      "Calzada Lázaro Cárdenas",
      "De avenida Vallarta a la salida a Zapotlanejo · " + scene.calzada.km.toLocaleString("es-MX") + " km",
    );
  } else {
    const stop = stops[index],
      [x, y] = plane(stop.point);
    glide({
      x,
      y: y - 8,
      z: viewport.width < 550 ? 1.48 : 1.82,
    });
    showTip(stop.name, "Calzada Lázaro Cárdenas");
  }
  const nav = document.createElement("div");
  nav.className = "corredor-nav";
  function button(label, fn) {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = label;
    el.onclick = fn;
    nav.append(el);
  }
  if (index < 0) button("Recorrer la calzada", () => viewLazaroCardenas(0));
  else {
    if (index > 0) button("Anterior", () => viewLazaroCardenas(index - 1));
    if (index < stops.length - 1) button("Siguiente", () => viewLazaroCardenas(index + 1));
    button("Vista completa", () => viewLazaroCardenas());
  }
  tip.append(nav);
}
function drawVenuePerimeter() {
  const place = scene.metroPlaces[viewport.selected];
  if (
    !place?.ring ||
    viewport.camera.z > 1.8 ||
    (!place.contributed && !["ciudad-del-sol", "abastos", "zoologico"].includes(viewport.selected))
  )
    return;
  viewport.city.save();
  screenTransform(viewport.city);
  viewport.city.beginPath();
  for (const ring of place.sectors || [place.ring]) path(viewport.city, pointsAt(ring), true);
  viewport.city.lineWidth = 1.5;
  viewport.city.setLineDash([5, 4]);
  viewport.city.strokeStyle = "#564f409e";
  viewport.city.stroke();
  if (viewport.selected === "ciudad-del-sol" && viewport.camera.z < 0.7) {
    viewport.city.setLineDash([]);
    viewport.city.lineWidth = 1.4;
    viewport.city.strokeStyle = "#7c662d";
    viewport.city.fillStyle = "#f9e9aa70";
    for (const [, p] of universityPlaces)
      if (p.roundabout) {
        const [x, y] = cameraPoint(p.point);
        viewport.city.beginPath();
        viewport.city.arc(x, y, Math.max(4.5, 7 - 3 * viewport.camera.z), 0, 2 * Math.PI);
        viewport.city.fill();
        viewport.city.stroke();
      }
  }
  viewport.city.restore();
}

let outerVenues;
export function initVenueState() {
  outerVenues = Object.entries(scene.metroPlaces).filter(([, p]) => p.outerPlate);

  universityPlaces = Object.entries(scene.metroPlaces)
    .filter(([, p]) => p.university || p.mappedVenue)
    .sort(
      ([, a], [, b]) =>
        (a.bounds[2] - a.bounds[0]) * (a.bounds[3] - a.bounds[1]) -
        (b.bounds[2] - b.bounds[0]) * (b.bounds[3] - b.bounds[1]),
    );
  landmarkHitMasks = new Map();
  trafficPrecincts = Object.values(scene.metroPlaces)
    .filter((place) => place.excludeThroughTraffic)
    .flatMap((place) =>
      place.sectors ? place.sectors.map((ring) => ({ ring, bounds: outlineBounds(ring) })) : [place],
    );
  corridorPaths = scene.calzada.lines.map((points) => ({
    points,
    bounds: outlineBounds(points),
  }));
}

export {
  outerVenues,
  drawLazaroCardenas,
  drawVenuePerimeter,
  inUniversityBounds,
  placeInView,
  publicStreetRuns,
  replacedByLandmark,
  trafficPrecincts,
  universityImage,
  universityPlaces,
  viewLazaroCardenas,
  visitUniversityAt,
};
