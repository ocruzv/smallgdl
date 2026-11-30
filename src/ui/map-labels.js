import { places } from "../places/catalog.js";
import { focusPlace, showTip, updateSelection } from "../core/navigation.js";
import { clamp, frame, length, scene, tip, viewport } from "../core/viewport.js";
import { cameraPoint, segment } from "../render/geometry.js";
import { atlasLandmarks, landmarkSymbol } from "../render/panorama.js";
import { transitState } from "../mobility/transit.js";

const icon = (name) => '<svg class="icon" aria-hidden="true"><use href="#icon-' + name + '"/></svg>';
let labelLayer;
const labels = [];
let stationGroups;
function positionLabels() {
  if (labelLayer.hidden) return;
  const atlasZoom = viewport.camera.z < 0.24;
  labelLayer.classList.toggle("atlas-labels", atlasZoom);
  const occupied = [];
  const mapRect = frame.getBoundingClientRect();
  const controlBounds = [...frame.querySelectorAll(".map-tools,.sim-controls,.atlas-bar,.map-locator")].map(
    (control) => {
      const r = control.getBoundingClientRect();
      return [r.left - mapRect.left, r.top - mapRect.top, r.right - mapRect.left, r.bottom - mapRect.top];
    },
  );
  const overlaps = (a, x, y, w, h) =>
    x + w / 2 > a[0] - 4 && x - w / 2 < a[2] + 4 && y - h < a[3] + 4 && y > a[1] - 4;
  const ordered = viewport.selected
    ? [
        ...labels.filter((entry) => entry.key === viewport.selected),
        ...labels.filter((entry) => entry.key !== viewport.selected),
      ]
    : labels;
  for (const entry of ordered) {
    const { button, point, offset, key, isStation, name } = entry;
    let [x, y] = cameraPoint(point, offset);
    if (key === viewport.selected && scene.neighborhoods[key] && !tip.hidden && viewport.camera.z > 0.85) {
      button.hidden = true;
      continue;
    }
    if (atlasZoom && atlasLandmarks[key]) {
      const sym = landmarkSymbol(key);
      x = sym.x;
      y = sym.y + 19;
    }
    const general = viewport.camera.z < 0.24;
    const broad = new Set([...Object.keys(atlasLandmarks), ...Object.keys(scene.neighborhoods)]);
    if (places[key]?.terrainRadius && viewport.camera.z > 0.9 && viewport.selected !== key) {
      button.hidden = true;
      continue;
    }
    if (
      general &&
      (isStation || !broad.has(key)) &&
      viewport.selected !== key &&
      !(places[key]?.terrainRadius && viewport.camera.z >= 0.095) &&
      !(viewport.selected === "ciudad-del-sol" && places[key]?.roundabout)
    ) {
      button.hidden = true;
      continue;
    }
    if (places[key]?.universityDetail && viewport.camera.z < 1.8 && key !== viewport.selected) {
      button.hidden = true;
      continue;
    }
    if (isStation && viewport.camera.z < 0.55) {
      button.hidden = true;
      continue;
    }
    if (transitState.networkWide && viewport.camera.z < 0.17) {
      button.hidden = true;
      continue;
    }
    if (isStation) {
      button.hidden = true;
      continue;
    }
    const nearbyOnly = viewport.width < 550 && (key === "cityHall" || key === "market");
    if (
      x < 12 ||
      x > viewport.width - 12 ||
      y < 26 ||
      y > viewport.height - 9 ||
      (nearbyOnly && viewport.selected !== key && viewport.camera.z < viewport.home.z * 1.55)
    ) {
      button.hidden = true;
      continue;
    }
    button.hidden = false;
    const w = button.offsetWidth,
      h = button.offsetHeight;
    const shift = isStation && name === "San Juan de Dios" ? -9 : 0;
    let lx = clamp(x + shift, w / 2 + 6, viewport.width - w / 2 - 6);
    let ly = y;
    for (const a of controlBounds) {
      if (!overlaps(a, lx, ly, w, h)) continue;
      if (a[0] > viewport.width / 2) lx = Math.min(lx, a[0] - w / 2 - 6);
      else ly = a[1] - 6;
    }
    for (const a of occupied) {
      if (overlaps(a, lx, ly, w, h)) ly = a[1] - 5;
    }
    if (
      (general && y - ly > 12) ||
      ly - h < 3 ||
      (key === "cityHall" && viewport.selected !== key && y - ly > 29)
    ) {
      button.hidden = true;
      continue;
    }
    button.style.left = lx + "px";
    button.style.top = ly + "px";
    occupied.push([lx - w / 2, ly - h, lx + w / 2, ly]);
    if (Math.hypot(lx - x, ly - y) > 13) segment(viewport.city, [lx, ly], [x, y + 5], "#77633b9c", 1);
  }
}
let routes;

export function initLabelState() {
  labelLayer = document.querySelector("#labels");
  for (const [key, place] of Object.entries(places)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "map-tag " + (place.featured ? "tag-featured" : "tag-secondary");
    button.dataset.place = key;
    button.innerHTML = icon(place.icon);
    button.append(document.createTextNode(place.short));
    button.setAttribute("aria-label", place.name);
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => focusPlace(key));
    labelLayer.append(button);
    const anchor = key === "cathedral" ? [-456.7, 38] : place.point;
    labels.push({
      button,
      point: anchor,
      offset: place.height + 7,
      name: place.short,
      key,
    });
  }
  stationGroups = Map.groupBy(scene.stops, (stop) => stop.name);
  for (const [name, stops] of stationGroups) {
    const point = stops.reduce(
      (p, s) => [p[0] + s.point[0] / stops.length, p[1] + s.point[1] / stops.length],
      [0, 0],
    );
    const button = document.createElement("button");
    button.type = "button";
    button.className = "map-tag tag-stop";
    button.innerHTML = icon("bus");
    button.append(document.createTextNode(name));
    button.setAttribute("aria-label", "Estación " + name);
    button.addEventListener("click", () => {
      updateSelection(null);
      showTip(name, "Estación de Mi Macro Calzada");
    });
    labelLayer.append(button);
    labels.push({
      button,
      point,
      offset: name === "San Juan de Dios" ? 5 : 9,
      isStation: true,
      name,
    });
  }
  routes = scene.routes.map((route) => {
    const { points, stops, direction } = route;
    const distance = [0];
    for (let i = 1; i < points.length; i++) distance.push(distance[i - 1] + length(points[i], points[i - 1]));
    const total = distance.at(-1);
    const speed = 15;
    const dwell = 3.6;
    const pauses = stops
      .map((id) => {
        const { point } = scene.stops.find((stop) => stop.id === id);
        let best = Infinity,
          along = 0;
        for (let i = 1; i < points.length; i++) {
          const [a, b] = [points[i - 1], points[i]];
          const dx = b[0] - a[0],
            dy = b[1] - a[1],
            len = distance[i] - distance[i - 1];
          if (!len) continue;
          const t = clamp(((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / (len * len), 0, 1);
          const error = length(point, [a[0] + t * dx, a[1] + t * dy]);
          if (error < best) {
            best = error;
            along = distance[i - 1] + t * len;
          }
        }
        return along;
      })
      .sort((a, b) => a - b)
      .map((d, i) => ({
        start: d / speed + i * dwell,
        d,
      }));
    const [entry, exit] = scene.tunnel[direction].map((i) => distance[i]);
    return {
      points,
      distance,
      entry,
      exit,
      duration: total / speed + pauses.length * dwell,
      direction,
      speed,
      dwell,
      pauses,
      total,
      offsets: Array.from(
        {
          length: Math.ceil(total / 660),
        },
        (_, i) => (i + (direction === "0" ? 0.33 : 0.75)) / Math.ceil(total / 660),
      ),
    };
  });
}

export { icon, labelLayer, labels, positionLabels };
