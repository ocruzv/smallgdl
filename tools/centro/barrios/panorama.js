// Runs only in the offline Chromium workshop. Reuse the atlas' own metric projection, roofs and walls.
import "../../../src/boot.js";
import { viewport, scene } from "../../../src/core/viewport.js";
import { inversePlane, plane } from "../../../src/core/projection.js";
import { cathedralCentre, neighbourhoodRadius } from "../../../src/places/barrios-centro.js";
import { civicView } from "../../../src/places/civic.js";
import { regionalBase } from "../../../src/render/metropolis.js";
import { metro, metroCells, metPictures, localGroups } from "../../../src/tiles/metropolis.js";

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

globalThis.paintRegion = async function (i, j, original) {
  const left = -10680 + i * 800,
    top = -6730 + j * 800,
    size = 1280;
  const pixels = 512,
    step = 800 / pixels;
  const [u, v] = plane(cathedralCentre);
  const dx = Math.max(left - u, u - left - 800, 0);
  const dy = Math.max(top - v, v - top - 800, 0) / 0.65;
  if (Math.hypot(dx, dy) >= neighbourhoodRadius) return null;
  const mask = canvas(pixels).getContext("2d"),
    data = mask.createImageData(pixels, pixels);
  const [[west, south], [east, north]] = scene.bounds;
  let changed = false;
  for (let y = 0; y < pixels; y++)
    for (let x = 0; x < pixels; x++) {
      const [e, n] = inversePlane(left + (x + 0.5) * step, top + (y + 0.5) * step);
      const coreDistance = Math.max(west - e, e - east, south - n, n - north, 0);
      const edge = neighbourhoodRadius - Math.hypot(e - cathedralCentre[0], n - cathedralCentre[1]);
      const alpha = Math.max(0, Math.min(1, edge / 75, coreDistance / 35));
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
  });
  Object.assign(viewport.camera, { x: left + 400, y: top + 400, z: size / 800 });
  const render = () => {
    viewport.city.setTransform(1, 0, 0, 1, 0, 0);
    civicView();
    regionalBase();
  };
  render();
  // A downloaded cell gets a second pass once all decompressed geometries and art are ready.
  const cells = [...metroCells.values()].filter((c) => metro.cells[c.i + "_" + c.j]?.[0]);
  await localGroups.ready();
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
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(mask.canvas, 0, 0);
  ctx.globalCompositeOperation = "destination-over";
  ctx.drawImage(await picture(original), 0, 0);
  return result.toDataURL("image/webp", 0.92).split(",")[1];
};
