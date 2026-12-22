import { visibleDetail } from "../tiles/centre-detail.js";
import { drawOpeningRegion } from "../core/arrival-view.js";
import { resourceURL } from "../data/resources.js";
import { queueRedraw } from "../core/navigation.js";
import { scene, viewport } from "../core/viewport.js";
import { beginTerrain, finishTerrain, terrainState } from "../terrain/surface.js";
import { clipToLand, screenTransform } from "./geometry.js";
import { civicNames, civicView, historicStations, outsideCivic } from "../places/civic.js";
import { drawNetwork, drawNetworkTerminals, drawOuterGround, transitState } from "../mobility/transit.js";
import { positionBells } from "../ui/stories.js";
import { coveringPlate, atlasForeground, drawAtlasPaper } from "./panorama.js";
import { drawSummitMasts, drawTerrainPhotos, touchesOuterGround } from "../places/overlays.js";
import { districtOutline } from "../places/districts.js";
import { updateWeather } from "../sky/weather.js";
import { drawSkyGround, drawSkyLabels, flightState } from "../sky/flights.js";
import { regionalBase } from "./metropolis.js";
import { fetchCarsForView } from "../mobility/road-vehicles.js";
import { collectWalks } from "../mobility/pedestrians.js";
import {
  metPictures,
  tileState,
  illustration,
  centreImage,
  arrivalOverview,
  metU,
  metV,
  placeRaster,
} from "../tiles/metropolis.js";
import { drawGrades } from "./crossings.js";
import { drawLazaroCardenas, drawVenuePerimeter } from "../places/venues.js";
import { arrivalState, drawArrivalAir } from "../core/arrival.js";
import { drawTrafficLayer } from "../mobility/traffic.js";
import { drawLocator } from "../ui/explorer.js";
import { positionLabels } from "../ui/map-labels.js";
import { drawVehicles } from "../mobility/animation.js";

let publishedFrame = 0;
let detailCache;
function landingFor(x, y, z) {
  const w = viewport.width / (2 * z),
    h = viewport.height / (2 * z);
  return illustration.landings?.find(
    (r) => x - w >= r.x && x + w <= r.x + r.w && y - h >= r.y && y + h <= r.y + r.h,
  );
}
function tilesForView(x, y, z) {
  const dx = viewport.width / (2 * z),
    dy = viewport.height / (2 * z);
  return visibleDetail(
    illustration.tiles,
    illustration.size,
    [x - dx, y - dy, x + dx, y + dy],
    z * viewport.dpr <= illustration.scale / 2,
  );
}
function requestDetail(source, fallback) {
  let entry = detailCache.get(source);
  if (!entry) {
    const image = new Image();
    entry = {
      image,
      ready: false,
      frame: publishedFrame,
    };
    detailCache.set(source, entry);
    image.src = resourceURL(source);
    image
      .decode()
      .catch((error) => {
        if (!fallback || fallback === source) throw error;
        image.src = resourceURL(fallback);
        return image.decode();
      })
      .then(() => {
        if (detailCache.get(source) !== entry) return;
        entry.ready = true;
        queueRedraw();
      })
      .catch(() => {
        entry.failed = true;
        queueRedraw();
      });
  }
  entry.frame = publishedFrame;
  return entry;
}
function redraw() {
  const screen = viewport.cityCanvas,
    ctx = viewport.city,
    screenHeight = viewport.height;
  try {
    paintMapFrame();
  } finally {
    // A failed draw must never leave the next zoom measuring the padded offscreen canvas.
    if (terrainState.paintingFlatGround) {
      viewport.cityCanvas = screen;
      viewport.city = ctx;
      viewport.height = screenHeight;
      terrainState.paintingFlatGround = false;
      terrainState.terrainStage = null;
    }
  }
}
function paintCentro(flying, landing) {
  const z = viewport.camera.z;
  if (z <= 0.26) return;
  const ctx = viewport.city;
  ctx.save();
  // The region already includes this illustration at the resolution of the adjacent streets.
  const t = Math.min(1, (z - 0.26) / 0.26);
  ctx.globalAlpha *= t * t * (3 - 2 * t);
  paintCentroDetail(flying);
  if (landing) {
    const photo = detailCache.get(landing.src);
    if (photo?.ready) placeRaster(photo.image, [landing.x, landing.y, landing.w, landing.h]);
  }
  ctx.restore();
}
function paintCentroDetail(flying) {
  const z = viewport.camera.z,
    viewLeft = viewport.camera.x - viewport.width / (2 * z),
    viewTop = viewport.camera.y - viewport.height / (2 * z);
  const x0 = (illustration.left - viewLeft) * z,
    y0 = (illustration.top - viewTop) * z;
  viewport.city.imageSmoothingEnabled = true;
  viewport.city.imageSmoothingQuality = "high";
  if (
    x0 >= viewport.width ||
    y0 >= viewport.height ||
    x0 + illustration.width * z < 0 ||
    y0 + illustration.height * z < 0
  )
    return;
  const overview = centreImage(!flying && z * viewport.dpr > 0.42 && z * viewport.dpr <= 1.25);
  if (overview.complete && overview.naturalWidth) {
    viewport.city.drawImage(overview, x0, y0, illustration.width * z, illustration.height * z);
  }
  if (z * viewport.dpr > 1.25) {
    const landing = landingFor(viewport.camera.x, viewport.camera.y, z);
    if (landing) {
      const entry = flying ? detailCache.get(landing.src) : requestDetail(landing.src);
      if (entry?.ready) {
        viewport.city.drawImage(
          entry.image,
          (landing.x - viewLeft) * z,
          (landing.y - viewTop) * z,
          landing.w * z,
          landing.h * z,
        );
        return;
      }
      if (!entry?.failed) return;
    }
    const bleed = illustration.bleed;
    for (const part of tilesForView(viewport.camera.x, viewport.camera.y, z)) {
      const { x, y, size: s, source, tile } = part,
        tx = (x - viewLeft) * z,
        ty = (y - viewTop) * z;
      const fragment = s !== illustration.size;
      let entry = flying ? detailCache.get(source) : requestDetail(source, fragment ? null : tile.image);
      let parent = false;
      if (!entry?.ready) {
        const full = tile.compact || tile.image;
        if (entry?.failed && fragment && !flying) requestDetail(full, tile.image);
        entry = [full, tile.medium].map((key) => detailCache.get(key)).find((candidate) => candidate?.ready);
        parent = true;
      }
      if (!entry?.ready) continue;
      // Neighbouring tiles share one snapped edge. Extra source pixels provide
      // the filtering kernel with continuous image data on both sides.
      const left = Math.round(tx * viewport.dpr) / viewport.dpr,
        top = Math.round(ty * viewport.dpr) / viewport.dpr;
      const right = Math.round((tx + s * z) * viewport.dpr) / viewport.dpr,
        bottom = Math.round((ty + s * z) * viewport.dpr) / viewport.dpr;
      const scale = entry.image.naturalWidth / ((parent ? illustration.size : s) + bleed * 2);
      const sourcePad = bleed * scale,
        sourceSize = s * scale;
      viewport.city.drawImage(
        entry.image,
        sourcePad + (parent ? (x - tile.x) * scale : 0),
        sourcePad + (parent ? (y - tile.y) * scale : 0),
        sourceSize,
        sourceSize,
        left,
        top,
        right - left,
        bottom - top,
      );
    }
  }
  const pixelBudget = 18 * ((illustration.size + 2 * illustration.bleed) * illustration.scale) ** 2;
  let pixels = 0;
  for (const entry of detailCache.values()) pixels += entry.image.naturalWidth * entry.image.naturalHeight;
  if (detailCache.size > 64 || pixels > pixelBudget) {
    const stale = [...detailCache.entries()]
      .filter(([, e]) => e.frame < publishedFrame)
      .sort((a, b) => a[1].frame - b[1].frame);
    for (const [key, entry] of stale) {
      if (detailCache.size <= 64 && pixels <= pixelBudget) break;
      pixels -= entry.image.naturalWidth * entry.image.naturalHeight;
      detailCache.delete(key);
    }
  }
}
// During the opening camera move the city is already drawn into registered rasters.
// Request detail for the landing viewport once and paint the regular interactive scene on arrival.
function paintApproach() {
  const ctx = viewport.city,
    { x, y, z } = arrivalState.destination;
  screenTransform(ctx);
  ctx.fillStyle = "#e8e0ce";
  ctx.fillRect(0, 0, viewport.width, viewport.height);
  drawAtlasPaper();
  drawOpeningRegion(ctx, arrivalOverview, viewport.camera, metU, metV, viewport.width, viewport.height);
  if (z * viewport.dpr > 1.25) {
    const landing = landingFor(x, y, z);
    if (!landing || requestDetail(landing.src).failed)
      for (const { source, size, tile } of tilesForView(x, y, z))
        requestDetail(source, size === illustration.size ? tile.image : null);
  }
  ctx.save();
  clipToLand(ctx);
  paintCentro(true, landingFor(x, y, z));
  ctx.restore();
  drawArrivalAir();
  drawLocator();
}
function paintMapFrame() {
  viewport.staticFrame = 0;
  publishedFrame++;
  if (arrivalState.arrivalFlight) {
    paintApproach();
    return;
  }
  updateWeather();
  viewport.plate = !transitState.networkWide && !viewport.fastTransit && coveringPlate();
  if (viewport.plate) {
    const plate = metPictures[viewport.plate];
    if (!plate || (plate.complete && !plate.naturalWidth)) viewport.plate = null;
  }
  if (viewport.plate) {
    const key = viewport.plate;
    const img = metPictures[key];
    screenTransform(viewport.city);
    viewport.city.fillStyle = "#e8e0ce";
    viewport.city.fillRect(0, 0, viewport.width, viewport.height);
    viewport.city.imageSmoothingQuality = "high";
    if (img.naturalWidth) placeRaster(img, scene.neighborhoods[key].rect);
    else placeRaster(arrivalOverview, [-10680, -6730, 5368 / 0.256, 3540 / 0.256]);
    transitState.stationHits = [];
    tileState.movingHits = [];
    return finishFrame();
  }
  const terrainTarget = beginTerrain();
  screenTransform(viewport.city);
  viewport.city.fillStyle = "#e8e0ce";
  viewport.city.fillRect(0, 0, viewport.width, viewport.height);
  civicView();
  if (!transitState.networkWide) drawAtlasPaper();
  if (touchesOuterGround()) {
    if (flightState.skyMode) drawSkyGround();
    else drawOuterGround();
    drawTerrainPhotos(true);
    outsideCivic();
  }
  regionalBase();
  if (!viewport.fastTransit) {
    fetchCarsForView();
    collectWalks();
  }
  viewport.city.save();
  clipToLand(viewport.city);
  paintCentro(viewport.fastTransit);
  if (viewport.camera.z > 0.3) drawGrades();
  viewport.city.restore();
  drawVenuePerimeter();
  atlasForeground();
  drawArrivalAir();
  historicStations();
  if (!flightState.skyMode) drawNetwork();
  else transitState.stationHits = [];
  drawTrafficLayer();
  districtOutline();
  if (viewport.selected === "lazaro-cardenas" && viewport.camera.z < 0.5) drawLazaroCardenas();
  finishTerrain(terrainTarget);
  drawSummitMasts();
  if (flightState.skyMode) drawSkyLabels();
  else if (transitState.showStops) drawNetworkTerminals();
  finishFrame();
}
function finishFrame() {
  drawLocator();
  positionLabels();
  positionBells();
  if (!viewport.plate) civicNames();
  const z = viewport.camera.z;
  const meters =
    [2000, 1000, 500, 200, 100, 50, 25, 10].find((m) => m * z <= (viewport.width < 550 ? 90 : 140)) || 10;
  document.querySelector("#scale-bar").style.width = meters * z + "px";
  document.querySelector("#scale-value").textContent = meters >= 1000 ? meters / 1000 + " km" : meters + " m";
  drawVehicles(true);
}

export function initFrameState() {
  detailCache = new Map();
}

export { publishedFrame, redraw };
