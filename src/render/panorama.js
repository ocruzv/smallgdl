import { clamp, scene, tilt, viewport } from "../core/viewport.js";
import {
  loadPicture,
  metPictures,
  metro,
  metroOrigin,
  placeRaster,
  regionRadius,
} from "../tiles/metropolis.js";
import { universityImage } from "../places/venues.js";
import { terrainOffset } from "../terrain/surface.js";
import { cameraPoint } from "./geometry.js";

let panoramaTilesSeen;
let panoramaPass = 0;
const panoramaLevels = {
  city: ["panoramaTiles", -10680, -6730, 800, 26, 17, 0.4, 1.85],
  outer: ["panoramaExterior", -25080, -16330, 1600, 31, 20, 0.36, 1.4],
  valley: ["panoramaLejano", -25080, -16330, 3200, 15, 10, 0.11, 0.56],
};
function drawPanoramaTiles(level = "city") {
  const [field, left, top, span, maxX, maxY, zMin, zMax] = panoramaLevels[level];
  const z = viewport.camera.z,
    sources = metro[field];
  if (!sources || z < zMin || z > zMax) return;
  const x0 = Math.max(0, Math.floor((viewport.camera.x - viewport.width / (2 * z) - left) / span));
  const y0 = Math.max(0, Math.floor((viewport.camera.y - viewport.height / (2 * z) - top) / span));
  const x1 = Math.min(maxX, Math.floor((viewport.camera.x + viewport.width / (2 * z) - left) / span));
  const y1 = Math.min(maxY, Math.floor((viewport.camera.y + viewport.height / (2 * z) - top) / span));
  panoramaPass++;
  viewport.city.save();
  viewport.city.globalAlpha *= Math.min(1, Math.max(0, (z - zMin) / (zMin * 0.3)));
  for (let j = y0; j <= y1; j++)
    for (let i = x0; i <= x1; i++) {
      const key = i + "_" + j,
        source = sources[key];
      if (!source) continue;
      let tile = panoramaTilesSeen.get(source);
      if (!tile) {
        if (viewport.fastTransit) continue;
        tile = {
          img: loadPicture(source),
          pass: panoramaPass,
        };
        panoramaTilesSeen.set(source, tile);
      }
      tile.pass = panoramaPass;
      if (tile.img.complete && tile.img.naturalWidth) {
        placeRaster(tile.img, [left + i * span, top + j * span, span, span]);
      }
    }
  viewport.city.restore();
  if (panoramaTilesSeen.size > 72) {
    for (const [key, tile] of panoramaTilesSeen)
      if (tile.pass < panoramaPass - 2) panoramaTilesSeen.delete(key);
  }
}

// A small readable landmark at metropolitan scale grows continuously back into its physical footprint.
const atlasLandmarks = {
  zoologico: ["Zoológico", 29],
  riu: ["Hotel Riu", 32],
  "arcos-milenio": ["Arcos del Milenio", 25],
  cucei: ["CUCEI", 31],
  telmex: ["Auditorio Telmex", 28],
  cathedral: ["Centro Histórico", 45],
  basilica: ["Zapopan", 39],
  parian: ["Tlaquepaque", 35],
  charros: ["Charros", 34],
  astros: ["Arena Astros", 22],
  martires: ["Santuario de los Mártires", 38],
  jalisco: ["Estadio Jalisco", 35],
  provincia: ["Hermosa Provincia", 38],
  minerva: ["La Minerva", 25],
};
function landmarkSymbol(key) {
  const rect = key === "cathedral" ? metro.cathedralRect : metro.plates[key];
  const [u, v, w, h] = rect,
    z = viewport.camera.z,
    real = h * z;
  const k = clamp((0.3 - z) / 0.18, 0, 1);
  const size = real + Math.max(0, atlasLandmarks[key][1] - real) * k;
  const x = (u + w / 2 - viewport.camera.x) * z + viewport.width / 2;
  const y = (v + h - viewport.camera.y - terrainOffset(u + w / 2, v + h)) * z + viewport.height / 2;
  return {
    get img() {
      return key === "cathedral" ? metPictures["catedral-atlas"] : universityImage(key);
    },
    x,
    y,
    w: (size * w) / h,
    h: size,
    real,
  };
}
let shrineHitMask;
function hitShrine(mx, my) {
  const { img, x, y, w, h } = landmarkSymbol("martires");
  if (!img?.naturalWidth || mx < x - w / 2 || mx >= x + w / 2 || my < y - h || my >= y) return false;
  if (!shrineHitMask) {
    const canvas = document.createElement("canvas");
    canvas.width = 120;
    canvas.height = 96;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, 120, 96);
    shrineHitMask = ctx.getImageData(0, 0, 120, 96).data;
  }
  const px = Math.floor(((mx - x + w / 2) * 120) / w),
    py = Math.floor(((my - y + h) * 96) / h);
  return shrineHitMask[(py * 120 + px) * 4 + 3] > 100;
}
// The seven illustrated neighbourhoods have feathered margins. Only their
// central 84% covers the map. Keep the street layer available at the edges.
export function coveringPlate() {
  if (!viewport.illustrated || viewport.baking) return null;
  const { x, y, z } = viewport.camera;
  for (const [key, hood] of Object.entries(scene.neighborhoods)) {
    const [l, t, w, h] = hood.rect;
    if (
      Math.abs(x - l - w / 2) + viewport.width / (2 * z) <= w * 0.42 &&
      Math.abs(y - t - h / 2) + viewport.height / (2 * z) <= h * 0.42
    )
      return key;
  }
  return null;
}
function atlasForeground() {
  const z = viewport.camera.z;
  for (const [key, s] of Object.entries(scene.neighborhoods)) {
    if (!viewport.illustrated || viewport.fastTransit) break;
    const [x, y, w, h] = s.rect;
    if (
      x + w < viewport.camera.x - viewport.width / (2 * z) ||
      x > viewport.camera.x + viewport.width / (2 * z) ||
      y + h < viewport.camera.y - viewport.height / (2 * z) ||
      y > viewport.camera.y + viewport.height / (2 * z)
    )
      continue;
    // The detailed drawing emerges as the viewer enters its streets; keep the
    // neighborhood texture continuous when the whole district fits on screen.
    const screenShare = Math.min((z * w) / viewport.width, (z * h) / viewport.height);
    const t = clamp((screenShare - 0.24) / 0.9, 0, 1);
    if (!t) continue;
    const img = metPictures[key];
    if (!img?.naturalWidth) continue;
    viewport.city.save();
    viewport.city.globalAlpha = t * t * (3 - 2 * t);
    placeRaster(img, s.rect);
    viewport.city.restore();
  }
  if (z >= 0.3) return;
  for (const key of Object.keys(atlasLandmarks)) {
    const symbol = landmarkSymbol(key);
    const { x, y, w, h, real } = symbol;
    if (h - real < 0.25 || x + w < 0 || x - w > viewport.width || y < 0 || y - h > viewport.height) continue;
    const img = symbol.img;
    if (img?.naturalWidth) viewport.city.drawImage(img, x - w / 2, y - h, w, h);
  }
}
function drawAtlasPaper() {
  if (viewport.camera.z > 0.24) return;
  // The optical ground line and the lower bevel share the geographic clip ellipse.
  const [x, y] = cameraPoint(metroOrigin),
    rx = viewport.camera.z * regionRadius,
    ry = rx * tilt;
  if (
    x - rx < -viewport.width &&
    x + rx > 2 * viewport.width &&
    y - ry < -viewport.height &&
    y + ry > 2 * viewport.height
  )
    return;
  const lift = clamp(ry * 0.017, 2, 7);
  viewport.city.save();
  const paper = viewport.city.createLinearGradient(0, 0, viewport.width, viewport.height);
  paper.addColorStop(0, "#f4efe2");
  paper.addColorStop(1, "#dfd7c2");
  viewport.city.fillStyle = paper;
  viewport.city.fillRect(0, 0, viewport.width, viewport.height);
  viewport.city.beginPath();
  viewport.city.ellipse(x, y + lift, rx, ry, 0, 0, Math.PI * 2);
  viewport.city.shadowColor = "#52483342";
  viewport.city.shadowBlur = lift * 1.8;
  viewport.city.shadowOffsetY = lift * 0.85;
  const rim = viewport.city.createLinearGradient(x - rx, y, x + rx, y);
  rim.addColorStop(0, "#b1a185");
  rim.addColorStop(0.28, "#c7b89b");
  rim.addColorStop(0.7, "#a7987d");
  rim.addColorStop(1, "#b9a888");
  viewport.city.fillStyle = rim;
  viewport.city.fill();
  viewport.city.restore();
}

export function initPanoramaState() {
  panoramaTilesSeen = new Map();
  for (const [id, place] of Object.entries(scene.metroPlaces))
    if (place.overviewHeight && metro.plates[id])
      atlasLandmarks[id] = [place.short || place.name, place.overviewHeight];
}

export { atlasForeground, atlasLandmarks, drawAtlasPaper, drawPanoramaTiles, hitShrine, landmarkSymbol };
