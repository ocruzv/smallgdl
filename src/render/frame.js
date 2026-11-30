import { resourceURL } from "../data/resources.js";
import { queueRedraw } from "../core/navigation.js";
import { viewport } from "../core/viewport.js";
import { beginTerrain, finishTerrain, terrainState } from "../terrain/surface.js";
import { clipToLand, screenTransform } from "./geometry.js";
import { civicNames, civicView, historicStations, outsideCivic } from "../places/civic.js";
import { drawNetwork, drawNetworkTerminals, drawOuterGround, transitState } from "../mobility/transit.js";
import { atlasForeground, drawAtlasPaper } from "./panorama.js";
import {
  drawOuterCampuses,
  drawSummitMasts,
  drawTerrainPhotos,
  touchesOuterGround,
} from "../places/overlays.js";
import { districtOutline } from "../places/districts.js";
import { drawSkyGround, drawSkyLabels, flightState } from "../sky/flights.js";
import { regionalBase } from "./metropolis.js";
import { fetchCarsForView } from "../mobility/road-vehicles.js";
import { collectWalks } from "../mobility/pedestrians.js";
import { illustration, overview } from "../tiles/metropolis.js";
import { drawGrades } from "./crossings.js";
import { drawLazaroCardenas, drawVenuePerimeter } from "../places/venues.js";
import { drawArrivalAir } from "../core/arrival.js";
import { drawTrafficLayer } from "../mobility/traffic.js";
import { drawLocator } from "../ui/explorer.js";
import { positionLabels } from "../ui/map-labels.js";
import { drawVehicles } from "../mobility/animation.js";

let publishedFrame = 0;
let detailCache;
function requestDetail(tile) {
  let entry = detailCache.get(tile);
  if (!entry) {
    const image = new Image();
    entry = {
      image,
      ready: false,
      frame: publishedFrame,
    };
    detailCache.set(tile, entry);
    image.src = resourceURL(tile.image);
    image
      .decode()
      .then(() => {
        if (detailCache.get(tile) !== entry) return;
        entry.ready = true;
        queueRedraw();
      })
      .catch(() => {
        entry.ready = false;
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
function paintMapFrame() {
  viewport.staticFrame = 0;
  publishedFrame++;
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
  fetchCarsForView();
  collectWalks();
  viewport.city.save();
  clipToLand(viewport.city);
  const z = viewport.camera.z,
    viewLeft = viewport.camera.x - viewport.width / (2 * z),
    viewTop = viewport.camera.y - viewport.height / (2 * z);
  const x0 = (illustration.left - viewLeft) * z,
    y0 = (illustration.top - viewTop) * z;
  viewport.city.imageSmoothingEnabled = true;
  viewport.city.imageSmoothingQuality = "high";
  if (overview.complete && overview.naturalWidth) {
    viewport.city.drawImage(overview, x0, y0, illustration.width * z, illustration.height * z);
  }
  if (z * viewport.dpr > 1.25) {
    const s = illustration.size,
      bleed = illustration.bleed,
      sourcePad = bleed * illustration.scale,
      sourceSize = s * illustration.scale;
    for (const tile of illustration.tiles) {
      const tx = (tile.x - viewLeft) * z,
        ty = (tile.y - viewTop) * z;
      if (tx >= viewport.width || ty >= viewport.height || tx + s * z <= 0 || ty + s * z <= 0) continue;
      const entry = requestDetail(tile);
      if (!entry.ready) continue;
      // Neighbouring tiles share one snapped edge. Extra source pixels provide
      // the filtering kernel with continuous image data on both sides.
      const left = Math.round(tx * viewport.dpr) / viewport.dpr,
        top = Math.round(ty * viewport.dpr) / viewport.dpr;
      const right = Math.round((tx + s * z) * viewport.dpr) / viewport.dpr,
        bottom = Math.round((ty + s * z) * viewport.dpr) / viewport.dpr;
      viewport.city.drawImage(
        entry.image,
        sourcePad,
        sourcePad,
        sourceSize,
        sourceSize,
        left,
        top,
        right - left,
        bottom - top,
      );
    }
  }
  if (detailCache.size > 18) {
    const stale = [...detailCache.entries()]
      .filter(([, e]) => e.frame < publishedFrame)
      .sort((a, b) => a[1].frame - b[1].frame);
    for (const [tile] of stale.slice(0, Math.max(0, detailCache.size - 18))) detailCache.delete(tile);
  }
  if (viewport.camera.z > 0.3) drawGrades();
  viewport.city.restore();
  drawVenuePerimeter();
  atlasForeground();
  drawOuterCampuses();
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
  drawLocator();
  positionLabels();
  civicNames();
  const meters =
    [2000, 1000, 500, 200, 100, 50, 25, 10].find((m) => m * z <= (viewport.width < 550 ? 90 : 140)) || 10;
  document.querySelector("#scale-bar").style.width = meters * z + "px";
  document.querySelector("#scale-value").textContent = meters >= 1000 ? meters / 1000 + " km" : meters + " m";
  drawVehicles();
}

export function initFrameState() {
  detailCache = new Map();
}

export { publishedFrame, redraw };
