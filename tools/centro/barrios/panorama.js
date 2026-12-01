// Runs only in the offline Chromium workshop. Reuse the atlas' own metric projection, roofs and walls.
import "../../../src/boot.js";
import { viewport, scene } from "../../../src/core/viewport.js";
import { inversePlane, plane } from "../../../src/core/projection.js";
import { cathedralCentre, neighbourhoodRadius } from "../../../src/places/barrios-centro.js";
import { civicView } from "../../../src/places/civic.js";
import { regionalBase } from "../../../src/render/metropolis.js";
import {
  illustration,
  metro,
  metroCells,
  tileState,
  metPictures,
  localGroups,
} from "../../../src/tiles/metropolis.js";

import { drawOuterGround } from "../../../src/mobility/transit.js";
import coverage from "../../../data/coverage.json" with { type: "json" };
function canvas(size) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return c;
}
async function picture(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}
globalThis.readyToPaint = () => !!scene && !!metro && !!viewport.city;

let centreImage;
globalThis.paintRegion = async function (i, j, original, centreOnly) {
  const outer = !original,
    span = outer ? 1600 : 800,
    radius = outer ? coverage.surroundingsMetres : neighbourhoodRadius;
  const left = (outer ? -25080 : -10680) + i * span,
    top = (outer ? -16330 : -6730) + j * span,
    size = outer ? 2160 : 1280;
  const pixels = 512,
    step = span / pixels;
  const [u, v] = plane(cathedralCentre);
  const dx = Math.max(left - u, u - left - span, 0);
  const dy = Math.max(top - v, v - top - span, 0) / 0.65;
  if (Math.hypot(dx, dy) >= radius) return null;
  const mask = canvas(pixels).getContext("2d"),
    data = mask.createImageData(pixels, pixels);
  const [[west, south], [east, north]] = scene.bounds;
  const corners = [
    [left, top],
    [left + span, top],
    [left, top + span],
    [left + span, top + span],
  ].map(([x, y]) => inversePlane(x, y));
  const eastings = corners.map((p) => p[0]),
    northings = corners.map((p) => p[1]);
  const nearCentre =
    !outer &&
    Math.min(...eastings) < east + 65 &&
    Math.max(...eastings) > west - 65 &&
    Math.min(...northings) < north + 65 &&
    Math.max(...northings) > south - 65;
  if (centreOnly && !nearCentre) return null;
  let changed = false;
  for (let y = 0; y < pixels; y++)
    for (let x = 0; x < pixels; x++) {
      const [e, n] = inversePlane(left + (x + 0.5) * step, top + (y + 0.5) * step);
      const distance = Math.hypot(e - cathedralCentre[0], n - cathedralCentre[1]);
      const edge = outer ? Math.min(radius - distance, distance - neighbourhoodRadius + 90) : radius - distance;
      const alpha = Math.max(0, Math.min(1, edge / 75));
      data.data[(y * pixels + x) * 4 + 3] = Math.round(255 * alpha);
      if (alpha > 0) changed = true;
    }
  if (!changed) return null;
  mask.putImageData(data, 0, 0);
  const flat = canvas(size);
  Object.assign(viewport, {
    cityCanvas: flat,
    city: flat.getContext("2d"),
    width: size,
    height: size,
    dpr: 1,
    fastTransit: false,
    baking: true,
  });
  Object.assign(viewport.camera, { x: left + span / 2, y: top + span / 2, z: size / span });
  const render = () => {
    viewport.city.setTransform(1, 0, 0, 1, 0, 0);
    drawOuterGround();
    civicView();
    regionalBase();
  };
  render();
  // A downloaded cell gets a second pass once all decompressed geometries and art are ready.
  await localGroups.ready();
  render();
  const cells = [...metroCells.values()].filter((c) => c.frame === tileState.metroTick);
  const deadline = performance.now() + 30000;
  while (cells.some((c) => !c.ready)) {
    if (performance.now() > deadline) throw Error("Celdas incompletas en " + i + "_" + j);
    await new Promise((r) => setTimeout(r, 40));
  }
  render();
  const required = [metPictures["fachadas-barrios"], ...cells.map((c) => c.photo).filter(Boolean)];
  await Promise.all(required.map((img) => img.decode()));
  // Include the trees, landmarks and wall styles selected during the first detailed pass.
  await Promise.all([...globalThis.bakePictures].filter((img) => img.src).map((img) => img.decode()));
  render();
  globalThis.bakePictures.clear();
  const result = canvas(pixels),
    ctx = result.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(flat, 0, 0, pixels, pixels);
  if (nearCentre) {
    centreImage ??= picture(illustration.overview);
    const city = await centreImage;
    ctx.save();
    ctx.beginPath();
    for (const [index, corner] of [
      [west, south],
      [east, south],
      [east, north],
      [west, north],
    ].entries()) {
      const [u, v] = plane(corner);
      if (index === 0) ctx.moveTo((u - left) / step, (v - top) / step);
      else ctx.lineTo((u - left) / step, (v - top) / step);
    }
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(
      city,
      (illustration.left - left) / step,
      (illustration.top - top) / step,
      illustration.width / step,
      illustration.height / step,
    );
    ctx.restore();
  }
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(mask.canvas, 0, 0);
  ctx.globalCompositeOperation = "destination-over";
  if (original) ctx.drawImage(await picture(original), 0, 0);
  return result.toDataURL("image/webp", outer ? 0.76 : 0.84).split(",")[1];
};
