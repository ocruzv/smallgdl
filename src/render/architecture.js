import { addRoofRelief, roofAxis } from "./roofs.js";
import { world } from "../experiences/calendar.js";
import { drawMetropolitanWall, roofPattern } from "../places/tejido-metropolitano.js";
import { paintNeighbourhoodFront, coloniaMaterial, paintColoniaFront } from "../places/barrios-centro.js";
import {
  decodedPictures,
  districtFrontFor,
  requestPhoto,
  facadeMatrices,
  metPictures,
  metro,
  metroCells,
  pointsAt,
  visibleBox,
} from "../tiles/metropolis.js";
import { clamp, cosine, length, rise, sine, tilt, viewport } from "../core/viewport.js";
import { cameraPoint, groundTransform, path, polygon, segment } from "./geometry.js";
import { facadeDistrict } from "../places/districts.js";
import { treeOnTracks } from "../mobility/transit.js";
import { inPoly, nearStations } from "../places/civic.js";

const buildingState = {
  transitionCanvas: undefined,
};

function areaOnScreen(mid, radius = 75) {
  const [x, y] = cameraPoint(mid),
    pad = radius * viewport.camera.z;
  return x >= -pad && x <= viewport.width + pad && y >= -pad && y <= viewport.height + pad;
}
// Elevations are illustrative. Each packed street-facing edge was selected against the road geometry.
const houseWalls = [
  "#cc9181",
  "#d6c7ae",
  "#d3ad67",
  "#83a09c",
  "#bc866c",
  "#a9b098",
  "#d2b994",
  "#98afb7",
  "#c7ae98",
  "#aebe9f",
  "#bc9381",
  "#c2b7a5",
  "#b59b88",
  "#d3bea5",
  "#bc997f",
  "#c4b7a6",
];
const quietRoofs = ["#bfaaa0", "#c0aba0", "#cdbfac", "#b69481", "#c1b6a2", "#afac9d", "#cfbcad", "#b3917c"];
const sideWalls = ["#baaa94", "#b5a28e", "#c5b396", "#bc9985", "#d0c2a8", "#b9b6a1", "#c5af99", "#ad9d8c"];
function drawHouseFront(m, variant, meters) {
  const district = facadeDistrict(m),
    local = district >= 0 && m.h < 13 && m.seed % 5 !== 0;
  const atlas = local ? metPictures["fachadas-locales"] : metPictures.casas;
  if (!atlas?.naturalWidth) return;
  if (local) variant = district * 4 + (variant % 4);
  const w = atlas.width / 4,
    ht = atlas.height / 4;
  const sections = Math.max(1, Math.min(5, Math.round(meters / (m.h > 6.5 ? 11 : 8.5))));
  for (let j = 0; j < sections; j++) {
    const number = j ? Math.floor(variant / 4) * 4 + ((variant + j) % 4) : variant;
    viewport.city.drawImage(
      atlas,
      (number % 4) * w + 1,
      Math.floor(number / 4) * ht + 1,
      w - 2,
      ht - 2,
      (j * meters) / sections,
      0,
      meters / sections + 0.02,
      m.h,
    );
  }
}
function drawWarehouseWall(m, front, meters) {
  // Broad clear spans, a high clerestory and loading doors keep large sheds legible.
  viewport.city.fillStyle = "#64777266";
  viewport.city.fillRect(0, m.h * 0.21, meters, Math.min(1.4, m.h * 0.15));
  for (let x = 2.1; x < meters; x += 6.2) {
    viewport.city.fillStyle = "#b6b7a7";
    viewport.city.fillRect(x, m.h * 0.2, 0.23, m.h * 0.79);
  }
  if (front && meters > 14) {
    viewport.city.fillStyle = "#646c66";
    viewport.city.fillRect(meters * 0.16, m.h * 0.54, Math.min(5.5, meters * 0.24), m.h * 0.46);
  }
}
function drawSideWall(m, meters) {
  // On long courtyard or side elevations there are fewer openings than on the street.
  const h = m.h;
  if ((m.use === 1 || m.use === 6) && meters > 9 && h > 5.8) {
    const offset = 2.1 + (m.seed % 11) * 0.23;
    for (let x = offset; x < meters - 1.7; x += 8.3) {
      viewport.city.fillStyle = "#827e6e";
      viewport.city.fillRect(x, 1.7, 1.15, 1.05);
      viewport.city.fillStyle = "#d2c0a6";
      viewport.city.fillRect(x - 0.12, 2.75, 1.45, 0.18);
    }
  }
  viewport.city.fillStyle = "#675d4730";
  viewport.city.fillRect(0, Math.max(h * 0.88, h - 0.75), meters, Math.min(h * 0.12, 0.75));
  viewport.city.fillStyle = "#faf0da70";
  viewport.city.fillRect(0, 0.16, meters, 0.17);
}
function drawBusStopRoof(m) {
  const ctx = viewport.city,
    ring = m.rings[0],
    z = viewport.camera.z;
  const roof = pointsAt(ring, m.h);
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length];
    const sections = Math.max(1, Math.round(length(a, b) / 7));
    for (let j = 0; j < sections; j++) {
      const t = j / sections;
      const x = a[0] + (b[0] - a[0]) * t,
        y = a[1] + (b[1] - a[1]) * t;
      const foot = [x + (m.mid[0] - x) * 0.08, y + (m.mid[1] - y) * 0.08];
      segment(ctx, cameraPoint(foot), cameraPoint(foot, m.h), "#5b625d", Math.max(0.65, 0.19 * z));
    }
  }
  polygon(ctx, roof, "#969e96", "#646e68", Math.max(0.45, z * 0.12));
  if (ring.length !== 4) return;
  const i = length(ring[0], ring[1]) > length(ring[1], ring[2]) ? 0 : 1;
  const [a, b, c, d] = Array.from({ length: 4 }, (_, j) => ring[(i + j) % 4]);
  const sections = Math.max(1, Math.round(length(a, b) / 2.6));
  for (let j = 1; j < sections; j++) {
    const t = j / sections;
    const from = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const to = [d[0] + (c[0] - d[0]) * t, d[1] + (c[1] - d[1]) * t];
    segment(ctx, cameraPoint(from, m.h), cameraPoint(to, m.h), "#b9bfb4", Math.max(0.35, 0.09 * z));
  }
}
function metroBuilding(m) {
  if (m.openShelter) return drawBusStopRoof(m);
  const { rings, h, seed, cell } = m,
    z = viewport.camera.z,
    drop = h * rise * z;
  const area = rings.map((r) => pointsAt(r, h)),
    tops = area[0],
    house = m.use === 1 || m.use === 6;
  const variant = (h > 6.4 ? 8 : 0) + (seed % 8);
  const material = m.heritage || m.use === 2 ? seed % 2 : m.use === 4 && h < 12 ? 3 : 2;
  // A face in the geometry margin can be completely outside the viewport.
  // Decide before touching any of the lazy facade or roof texture getters.
  if (
    tops.every((p) => p[0] < -1) ||
    tops.every((p) => p[0] > viewport.width + 1) ||
    tops.every((p) => p[1] + drop < -1) ||
    tops.every((p) => p[1] > viewport.height + 1)
  )
    return;
  for (let n = 0; n < rings.length; n++) {
    const ring = rings[n],
      top = area[n],
      sign = m.winding[n];
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length,
        a = top[i],
        b = top[j],
        dx = b[0] - a[0],
        dy = b[1] - a[1];
      if (
        dx > 0 !== (sign !== n > 0) ||
        Math.abs(dx) < 0.36 ||
        Math.max(a[0], b[0]) < 0 ||
        Math.min(a[0], b[0]) > viewport.width ||
        Math.max(a[1], b[1]) + drop < 0 ||
        Math.min(a[1], b[1]) > viewport.height
      )
        continue;
      const lit = dy / dx > 0,
        front = n === 0 && (i === m.front || i === m.second);
      const paint = house && front ? houseWalls[variant] : m.use === 3 ? "#b8b8a8" : sideWalls[seed % 8];
      polygon(viewport.city, [a, b, [b[0], b[1] + drop], [a[0], a[1] + drop]], paint);
      const l = dx > 0 ? a : b,
        r = dx > 0 ? b : a,
        meters = length(ring[i], ring[j]);
      viewport.city.save();
      viewport.city.transform((r[0] - l[0]) / meters, (r[1] - l[1]) / meters, 0, drop / h, l[0], l[1]);
      if (z > 0.97 && Math.abs(dx) > 3.2) {
        const barrio = front && m.use !== 2 ? districtFrontFor(m) : null;
        const cell = barrio ? coloniaMaterial(barrio, m.use, h, meters, seed) : null;
        const districtFront =
          drawMetropolitanWall(viewport.city, m, front, meters, h, seed, metPictures) ||
          (barrio &&
            ((cell !== null &&
              paintColoniaFront(viewport.city, metPictures["fachadas-colonias"], cell, meters, h, seed)) ||
              ((h < 24 || barrio.shop !== null) &&
                paintNeighbourhoodFront(
                  viewport.city,
                  metPictures["fachadas-barrios"],
                  barrio,
                  meters,
                  h,
                  seed,
                ))));
        if (!districtFront) {
          if (house && front) drawHouseFront(m, variant, meters);
          else if (m.use === 3) drawWarehouseWall(m, front, meters);
          else if (!house && m.use !== 5) {
            const facade = metPictures["facade" + material];
            let pattern = facadeMatrices[material];
            if (!pattern && decodedPictures.has(facade))
              pattern = facadeMatrices[material] = viewport.city.createPattern(facade, "repeat");
            if (pattern) {
              const repeats = Math.max(1, Math.round(meters / 18)),
                uw = meters < 18 ? 19 : meters / repeats;
              pattern.setTransform(
                new DOMMatrix([
                  uw / facade.width,
                  0,
                  0,
                  h / (facade.height * Math.max(1, Math.round(h / 13))),
                  (seed % 6) * -3.5,
                  0,
                ]),
              );
              viewport.city.fillStyle = pattern;
              viewport.city.fillRect(0, 0, meters, h);
            }
          } else if (z > 1.6) drawSideWall(m, meters);
        }
      }
      // Emissive panes use the same perspective and occlusion as their wall.
      if (world.night > 0.18 && z > 1.2 && meters > 4 && h > 4 && (front || h > 19) && m.use !== 3) {
        const floors = Math.max(1, Math.round(h / 3.5)),
          bays = Math.min(36, Math.floor(meters / 3.7));
        viewport.city.save();
        viewport.city.globalAlpha = world.night * 0.88;
        for (let row = 0; row < floors; row++)
          for (let col = 0; col < bays; col++) {
            const k = (seed + 13 * row + col * 7 + ((row * col) % 9)) % 17;
            if (k > (world.minutes < 300 ? 1 : 4)) continue;
            viewport.city.fillStyle = k % 3 ? "#ffda8b" : "#ffedbd";
            viewport.city.fillRect(
              (meters * (col + 0.5)) / bays - 0.62,
              (h * (row + 0.5)) / floors - 0.71,
              1.22,
              1.35,
            );
          }
        viewport.city.restore();
      }
      viewport.city.fillStyle = lit ? "#ffe5af15" : "#17344438";
      viewport.city.fillRect(0, 0, meters, h);
      if (z > 1.5 && h > 3) {
        viewport.city.fillStyle = "#494f493b";
        viewport.city.fillRect(0, 0, meters, 0.33);
      }
      viewport.city.restore();
    }
  }
  viewport.city.beginPath();
  for (const rr of area) path(viewport.city, rr, true);
  viewport.city.fillStyle = quietRoofs[seed % 8];
  viewport.city.fill("evenodd");
  if (!cell.ortho && z > 1.1) {
    const pattern = roofPattern(viewport.city, metPictures["muestras-cubiertas"], m);
    if (pattern) {
      const [dx, dy] = (m.roofAxis ??= roofAxis(rings[0])),
        ax = (dx * cosine + dy * sine) * z * 0.8,
        ay = (dx * sine - dy * cosine) * z * 0.8;
      pattern.setTransform(new DOMMatrix([ax, ay * tilt, ay, -ax * tilt, tops[0][0], tops[0][1]]));
      viewport.city.fillStyle = pattern;
      viewport.city.fill("evenodd");
    }
  }
  // Roof footprints are allowed to cross a photography tile. Sample both sides of that edge.
  const left = Math.floor(m.b[0] / 512),
    right = Math.floor(m.b[2] / 512),
    bottom = Math.floor(m.b[1] / 512),
    top = Math.floor(m.b[3] / 512);
  viewport.city.save();
  viewport.city.clip("evenodd");
  for (let i = left; i <= right; i++)
    for (let j = bottom; j <= top; j++) {
      const owner = i === cell.i && j === cell.j ? cell : metroCells.get(i + "_" + j);
      if (owner && !owner.photo) requestPhoto(owner);
      if (!owner?.photo?.complete || !owner.photo.naturalWidth) continue;
      const [x, y] = cameraPoint([i * 512, (j + 1) * 512], h),
        a = (512 * z) / owner.photo.width;
      viewport.city.save();
      viewport.city.transform(cosine * a, sine * tilt * a, -sine * a, cosine * tilt * a, x, y);
      viewport.city.globalAlpha = owner.ortho ? 0.93 : 0.48;
      viewport.city.drawImage(owner.photo, 0, 0);
      viewport.city.restore();
    }
  viewport.city.restore();
  viewport.city.strokeStyle = "#665f5252";
  viewport.city.lineWidth = Math.max(0.39, z * 0.28);
  viewport.city.stroke();
  if (z > 1.35 && m.roofLines) {
    viewport.city.save();
    viewport.city.clip("evenodd");
    const seams = new Path2D();
    for (const [a, b] of m.roofLines) {
      const l = cameraPoint(a, h),
        r = cameraPoint(b, h);
      seams.moveTo(l[0], l[1]);
      seams.lineTo(r[0], r[1]);
    }
    viewport.city.strokeStyle = "#534a3b75";
    viewport.city.lineWidth = 0.32 * z;
    viewport.city.stroke(seams);
    viewport.city.translate(-0.16 * z, -0.23 * z);
    viewport.city.strokeStyle = "#f8e3c39e";
    viewport.city.lineWidth = 0.21 * z;
    viewport.city.stroke(seams);
    viewport.city.restore();
  }
  if (z > 1.04) {
    // Light catches two sides of the parapet, leaving the other edges open to shadow.
    for (let i = 0; i < tops.length; i++) {
      const a = tops[i],
        b = tops[(i + 1) % tops.length],
        dx = b[0] - a[0];
      if (Math.abs(dx) < 1) continue;
      const exposed = dx > 0 === m.winding[0];
      if (exposed) segment(viewport.city, a, b, "#fff0cdc2", Math.max(0.48, 0.36 * z));
    }
    if (!viewport.baking) addRoofRelief(viewport.city, m, cameraPoint, z, area);
  }
}
function metroTree(o) {
  if (
    treeOnTracks(o) ||
    nearStations.some(
      (q) =>
        o.pt[0] >= q.b[0] && o.pt[0] <= q.b[2] && o.pt[1] >= q.b[1] && o.pt[1] <= q.b[3] && inPoly(o.pt, q.r),
    )
  )
    return;
  const [x, y] = cameraPoint(o.pt),
    z = viewport.camera.z;
  const mix = (Math.imul(o.pt[0], 127) ^ Math.imul(o.pt[1], 359)) >>> 0;
  const img =
    metPictures[
      mix % 43 === 0 ? "jacaranda" : mix % 7 === 0 ? "limonero" : mix % 37 === 0 ? "palmera-barrio" : "laurel"
    ] || metPictures.laurel;
  if (!img?.naturalWidth) return;
  const w = o.size * (1.39 + (mix % 19) * 0.018) * z,
    h = (w * img.height) / img.width;
  const crownH = h * (0.94 + (mix % 9) * 0.018);
  viewport.city.drawImage(img, x - w / 2, y - crownH, w, crownH);
}
// Keep roads, landmarks and the same underlying aerial image registered through the zoom transition.

function drawTesoroTerrain() {
  const [l, b, r, t] = metro.laderaTesoro,
    view = visibleBox();
  if (view[2] < l || view[0] > r || view[3] < b || view[1] > t || viewport.camera.z < 0.24) return;
  const img = metPictures["ladera-tesoro"];
  if (!img.naturalWidth) return;
  viewport.city.save();
  groundTransform(viewport.city);
  viewport.city.scale(1, -1);
  viewport.city.globalAlpha = clamp((viewport.camera.z - 0.24) / 0.58, 0, 1);
  viewport.city.drawImage(img, l, -t, r - l, t - b);
  viewport.city.restore();
}
function shrineShadow(point) {
  const [x, y] = cameraPoint(point),
    z = viewport.camera.z,
    r = 61 * z;
  viewport.city.save();
  viewport.city.translate(x, y);
  viewport.city.scale(1, tilt);
  const shade = viewport.city.createRadialGradient(r * 0.11, r * 0.08, r * 0.76, r * 0.11, r * 0.08, r * 1.05);
  shade.addColorStop(0, "#302a2540");
  shade.addColorStop(1, "#302a2500");
  viewport.city.fillStyle = shade;
  viewport.city.fillRect(-r, -r, 2.3 * r, 2.2 * r);
  viewport.city.restore();
}
// The shared ends of adjacent OSM ways stay continuous across tile boundaries.

export { areaOnScreen, buildingState, drawTesoroTerrain, metroBuilding, metroTree, shrineShadow };
