import { plane, viewport, tilt, clamp, scene } from "../core/viewport.js";
import { inRing } from "../tiles/metropolis.js";
import { closePanel, enterCity, stopTour } from "../ui/explorer.js";
import { updateSelection, glide, showTip } from "../core/navigation.js";
import { groundTransform } from "../render/geometry.js";
import { ringPath } from "./civic.js";
let selectedDistrict = null;
export function clearDistrict() {
  selectedDistrict = null;
}
let districtCells;
function districtAt(x, y) {
  return (districtCells.get(Math.floor(x / 512) + "_" + Math.floor(y / 512)) || []).find(
    (d) =>
      x >= d[4][0] &&
      x <= d[4][2] &&
      y >= d[4][1] &&
      y <= d[4][3] &&
      d[5].some((poly) => inRing(x, y, poly[0]) && !poly.slice(1).some((r) => inRing(x, y, r))),
  );
}
function facadeDistrict(m) {
  if (m.districtStyle === undefined) {
    const [l, b, r, t] = m.b;
    m.districtStyle = districtAt((l + r) / 2, (b + t) / 2)?.[2] ?? -1;
  }
  return m.districtStyle;
}
function drawDistrict(d) {
  closePanel();
  stopTour();
  enterCity();
  updateSelection(null);
  selectedDistrict = d;
  const [u, v] = plane(d[3]),
    [l, b, r, t] = d[4];
  glide({
    x: u,
    y: v,
    z: clamp(
      Math.min((viewport.width * 0.8) / (r - l + 20), (viewport.height * 0.85) / ((t - b + 20) * tilt)),
      0.25,
      2.4,
    ),
  });
  showTip(d[0], d[1]);
}
function districtOutline() {
  if (!selectedDistrict) return;
  const d = selectedDistrict;
  viewport.city.save();
  groundTransform(viewport.city);
  viewport.city.lineWidth = 1.5 / viewport.camera.z;
  viewport.city.strokeStyle = "#785335bb";
  viewport.city.setLineDash([5 / viewport.camera.z, 4 / viewport.camera.z]);
  d.border ??= ringPath(d[5]);
  viewport.city.stroke(d.border);
  viewport.city.restore();
}

export function initDistricts() {
  districtCells = new Map();
  for (const d of scene.districts) {
    const [l, b, r, t] = d[4];
    for (let i = Math.floor(l / 512); i <= Math.floor(r / 512); i++)
      for (let j = Math.floor(b / 512); j <= Math.floor(t / 512); j++) {
        const key = i + "_" + j;
        if (!districtCells.has(key)) districtCells.set(key, []);
        districtCells.get(key).push(d);
      }
  }
  selectedDistrict = null;
}
export { districtAt, facadeDistrict, drawDistrict, districtOutline };
