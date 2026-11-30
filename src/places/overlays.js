import { focusPlace } from "../core/navigation.js";
import { places } from "./catalog.js";
import { length, rise, scene, tip, viewport } from "../core/viewport.js";
import { metPictures, metro, metroOrigin, placeRaster, regionRadius, visibleBox } from "../tiles/metropolis.js";
import { overlapsView } from "./civic.js";
import { cameraPoint, groundTransform, screenTransform } from "../render/geometry.js";
import { outerVenues, placeInView, universityImage } from "./venues.js";
import { transitState } from "../mobility/transit.js";
import { areaOnScreen } from "../render/architecture.js";

function placeLinks(key) {
  const links = places[key]?.links;
  if (!links?.length) return;
  const nav = document.createElement("div");
  nav.className = "corredor-nav";
  for (const { to, text } of links) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.onclick = () => focusPlace(to);
    nav.append(button);
  }
  tip.append(nav);
}
function drawTerrainPhotos(outside) {
  const view = visibleBox();
  for (const tile of scene.topography.tiles) {
    if (
      (!outside && tile.level === "regional") ||
      (tile.minZoom || 0) > viewport.camera.z ||
      !overlapsView(tile.bounds, view)
    )
      continue;
    const pic = metPictures[tile.art];
    if (!pic?.naturalWidth) continue;
    const [l, b, r, t] = tile.bounds;
    viewport.city.save();
    groundTransform(viewport.city);
    viewport.city.scale(1, -1);
    viewport.city.globalAlpha = outside || tile.level === "summit" ? 1 : 0.9;
    viewport.city.drawImage(pic, l, -t, r - l, t - b);
    viewport.city.restore();
  }
}
function drawOuterCampuses() {
  // Campuses intersecting the edge get one uninterrupted illustration across the detailed-city clip.
  for (const [key, p] of outerVenues) {
    if (!p.outerPlate || !placeInView(key, p)) continue;
    placeRaster(universityImage(key), metro.plates[key]);
  }
}
function touchesOuterGround() {
  if (transitState.networkWide) return true;
  const [l, b, r, t] = visibleBox();
  return [
    [l, b],
    [l, t],
    [r, b],
    [r, t],
  ].some((pt) => length(pt, metroOrigin) > regionRadius - 100);
}
function drawSummitMasts() {
  const z = viewport.camera.z;
  if (z < 0.075 || !areaOnScreen(scene.metroPlaces["cerro-del-cuatro"].point, 470)) return;
  viewport.city.save();
  screenTransform(viewport.city);
  viewport.city.lineCap = "round";
  for (const m of scene.topography.masts) {
    const [x, y] = cameraPoint(m.point),
      h = m.height * z * rise,
      base = Math.max(0.6, h * 0.032);
    if (x < 0 || x > viewport.width || y < 0 || y - h > viewport.height) continue;
    viewport.city.strokeStyle = "#343c3c";
    viewport.city.lineWidth = Math.max(0.7, Math.min(2.5, z * 1.05));
    viewport.city.beginPath();
    viewport.city.moveTo(x - base, y);
    viewport.city.lineTo(x, y - h);
    viewport.city.lineTo(x + base, y);
    viewport.city.stroke();
    if (h > 13) {
      const n = h > 40 ? 8 : 4;
      for (let i = 0; i < n; i++) {
        const t = i / n,
          next = (i + 1) / n,
          l = base * (1 - t),
          r = base * (1 - next);
        viewport.city.strokeStyle = i % 2 ? "#e7deca" : "#945a48";
        viewport.city.lineWidth = Math.max(0.7, z * 0.62);
        viewport.city.beginPath();
        viewport.city.moveTo(x - l, y - h * t);
        viewport.city.lineTo(x + r, y - h * next);
        viewport.city.lineTo(x - r, y - h * next);
        viewport.city.stroke();
      }
    }
  }
  viewport.city.restore();
}

export { drawOuterCampuses, drawSummitMasts, drawTerrainPhotos, placeLinks, touchesOuterGround };
