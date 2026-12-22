import { world } from "../experiences/calendar.js";
import { places } from "../places/catalog.js";
import { focusPlace } from "../core/navigation.js";
import { clamp, frame, scene, tip, viewport } from "../core/viewport.js";
import { cameraPoint, segment } from "../render/geometry.js";
import { atlasLandmarks, landmarkSymbol } from "../render/panorama.js";
import { transitState } from "../mobility/transit.js";

const icon = (name) => '<svg class="icon" aria-hidden="true"><use href="#icon-' + name + '"/></svg>';
let labelLayer;
const labels = [];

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
  const broad = atlasZoom
    ? new Set([...Object.keys(atlasLandmarks), ...Object.keys(scene.neighborhoods)])
    : null;
  const ordered = viewport.selected
    ? [
        ...labels.filter((entry) => entry.key === viewport.selected),
        ...labels.filter((entry) => entry.key !== viewport.selected),
      ]
    : labels;
  for (const entry of ordered) {
    const { button, point, offset, key } = entry;
    let [x, y] = cameraPoint(point, offset);
    if (
      viewport.plate ||
      (world.event && key === viewport.selected) ||
      (key === viewport.selected && scene.neighborhoods[key] && !tip.hidden && viewport.camera.z > 0.85)
    ) {
      button.hidden = true;
      continue;
    }
    if (atlasZoom && atlasLandmarks[key]) {
      const sym = landmarkSymbol(key);
      x = sym.x;
      y = sym.y + 19;
    }
    const general = viewport.camera.z < 0.24;

    if (places[key]?.terrainRadius && viewport.camera.z > 0.9 && viewport.selected !== key) {
      button.hidden = true;
      continue;
    }
    if (
      general &&
      !broad.has(key) &&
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
    if (transitState.networkWide && viewport.camera.z < 0.17) {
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
    let lx = clamp(x, w / 2 + 6, viewport.width - w / 2 - 6);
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
      offset: place.height + (key === "minerva" ? 15 : 7),
      name: place.short,
      key,
    });
  }
}

export { icon, labelLayer, labels, positionLabels };
