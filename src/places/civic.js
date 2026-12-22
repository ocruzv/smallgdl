import { readManifest } from "../data/resources.js";
import { queueRedraw } from "../core/navigation.js";
import coverage from "../../data/coverage.json" with { type: "json" };
import { clamp, frame, length, plane, rise, scene, tilt, viewport } from "../core/viewport.js";
import {
  highEnoughToSee,
  inRing,
  localGroups,
  inversePlane,
  metPictures,
  metroOrigin,
  outlineBounds,
  regionRadius,
  visibleBox,
} from "../tiles/metropolis.js";
import {
  drawTrackBeds,
  networkFloor,
  networkStations,
  stationIndex,
  subwayStops,
  transitGroups,
  transitState,
  transitTracks,
} from "../mobility/transit.js";
import {
  cameraPoint,
  groundTransform,
  max,
  min,
  polygon,
  screenTransform,
  segment,
} from "../render/geometry.js";
import { canopySections, materialFace, platformDetails, platformState } from "../mobility/platforms.js";
import { closePanel, enterCity, stopTour } from "../ui/explorer.js";
import { focusPlace, glide, showTip, updateSelection } from "../core/navigation.js";
import { areaOnScreen } from "../render/architecture.js";
import { hitShrine } from "../render/panorama.js";
import { visitUniversityAt } from "./venues.js";
import { terrainPickV } from "../terrain/surface.js";

const civicState = {
  civicFocus: undefined,
  stationFocus: undefined,
};

let civic;
const civicKinds = {
  mall: "Centro comercial",
  sports: "Unidad o recinto deportivo",
  park: "Parque",
  square: "Plaza pública",
};
const civicColors = {
  mall: "#925c43",
  sports: "#507054",
  park: "#457359",
  square: "#846b53",
};
let civicSites;
let sitesById;
let stationModels;
let modelsByStop;
const allCivicObjects = [];
let nearSites = [];
let nearStations = [];
let localHits = [];
let physicalObjects = [];
function civicPhotoFor(id) {
  return civic.photos[id] && metPictures["sitio-" + id];
}
function ringPath(r) {
  const p = new Path2D();
  for (const poly of r)
    for (const ring of poly) {
      p.moveTo(...ring[0]);
      for (let i = 1; i < ring.length; i++) p.lineTo(...ring[i]);
      p.closePath();
    }
  return p;
}
function boxOf(r, p) {
  return r.length ? outlineBounds(r.flat(2)) : [p[0] - 5, p[1] - 5, p[0] + 5, p[1] + 5];
}
function inPoly(pt, r) {
  return r.some((poly) => inRing(...pt, poly[0]) && !poly.slice(1).some((h) => inRing(...pt, h)));
}
function byFrame(f, x, y) {
  const c = Math.cos(f[2]),
    s = Math.sin(f[2]);
  return [f[0] + c * x - s * y, f[1] + s * x + c * y];
}
function quad(f, x1, y1, x2, y2) {
  return [
    [x1, y1],
    [x2, y1],
    [x2, y2],
    [x1, y2],
  ].map(([x, y]) => byFrame(f, x, y));
}
function foldStationName(n) {
  return n
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+[12]$/, "");
}
function overlapsView(box, view) {
  return box[0] <= view[2] && box[2] >= view[0] && box[1] <= view[3] && box[3] >= view[1];
}
function visibleStation(o, z) {
  if (!transitState.showStops) return false;
  if (o.station.k !== "access" || z < 0.92 || transitState.networkWide || viewport.baking) return true;
  // Historic stairs are drawn after the flat plate. Hide the object and its hit
  // target together if a closer building covers the entrance canopy.
  const [x, y] = o.p;
  if (x < min[0] || x > max[0] || y < min[1] || y > max[1]) return true;
  return highEnoughToSee(o.p, o.station.glass ? 3.74 : 2.28);
}
function civicView() {
  const v = visibleBox(120),
    z = viewport.camera.z;
  localHits = [];
  nearSites = civicSites.filter(
    (s) => overlapsView(s.box, v) && (z > 0.3 || s.star || s === civicState.civicFocus),
  );
  physicalObjects =
    z < 0.19
      ? []
      : allCivicObjects.filter((o) => overlapsView(o.b, v) && (o.type !== "station" || visibleStation(o, z)));
  nearStations = physicalObjects.filter((o) => o.type === "station");
}
function civicPhoto(ctx, s) {
  const bb = civic.photos[s.id],
    im = civicPhotoFor(s.id);
  if (!bb || !im?.naturalWidth) return false;
  ctx.save();
  ctx.scale(1, -1);
  ctx.drawImage(im, bb[0], -bb[3], bb[2] - bb[0], bb[3] - bb[1]);
  ctx.restore();
  return true;
}
function courtLines(d) {
  const ctx = viewport.city,
    [x, y, a, l, w] = d.f;
  if (l < 9 || w < 5) return;
  const ball = d.s.split(";")[0],
    sports = ["soccer", "football", "futsal", "tennis", "basketball", "volleyball", "handball", "multi"];
  if (!sports.includes(ball)) return;
  ctx.save();
  ctx.clip(d.path, "evenodd");
  ctx.translate(x, y);
  ctx.rotate(a);
  const halfL = l * 0.46,
    halfW = w * 0.44;
  ctx.strokeStyle = "#fcf0cdd9";
  ctx.lineWidth = clamp(Math.min(l, w) * 0.012, 0.16, 0.7);
  ctx.strokeRect(-halfL, -halfW, halfL * 2, halfW * 2);
  ctx.beginPath();
  ctx.moveTo(0, -halfW);
  ctx.lineTo(0, halfW);
  if (["soccer", "football", "futsal", "handball", "basketball", "multi"].includes(ball)) {
    ctx.moveTo(Math.min(w * 0.13, l * 0.08), 0);
    ctx.arc(0, 0, Math.min(w * 0.13, l * 0.08), 0, Math.PI * 2);
    for (const side of [-1, 1]) {
      const end = side * halfL,
        depth = l * (ball === "basketball" ? 0.17 : 0.135),
        span = w * (ball === "basketball" ? 0.14 : 0.25);
      ctx.rect(end, -span, -side * depth, 2 * span);
      if (ball === "basketball") {
        ctx.moveTo(end + Math.abs(span * 1.5), 0);
        ctx.arc(end, 0, span * 1.5, 0, 2 * Math.PI);
      }
      if (ball === "soccer" || ball === "futsal") {
        ctx.rect(end, -span * 0.45, -side * l * 0.047, span * 0.9);
      }
    }
  } else if (ball === "tennis") {
    ctx.rect(-l * 0.27, -w * 0.34, l * 0.54, w * 0.68);
    ctx.moveTo(-l * 0.27, 0);
    ctx.lineTo(l * 0.27, 0);
    ctx.moveTo(-halfL, -w * 0.34);
    ctx.lineTo(halfL, -w * 0.34);
    ctx.moveTo(-halfL, w * 0.34);
    ctx.lineTo(halfL, w * 0.34);
  }
  ctx.stroke();
  ctx.restore();
}
function prepareDetail(d) {
  if (d.r) d.path = ringPath(d.r);
  if (d.k === "path") {
    d.path = new Path2D();
    for (const pts of d.l) {
      d.path.moveTo(...pts[0]);
      for (let j = 1; j < pts.length; j++) d.path.lineTo(...pts[j]);
    }
  }
}
const gardens = new Set();
function loadGarden(key) {
  if (!key || gardens.has(key) || viewport.fastTransit) return;
  gardens.add(key);
  readManifest(civic.details[key])
    .then((rows) => {
      for (const [id, details] of rows) {
        const site = sitesById.get(id);
        for (const d of details) prepareDetail(d);
        site.d.push(...details);
      }
      queueRedraw();
    })
    .catch(() => setTimeout(() => gardens.delete(key), 4000));
}
function drawCivicGround() {
  if (viewport.camera.z < 0.16) return;
  viewport.city.save();
  groundTransform(viewport.city);
  for (const s of nearSites) {
    loadGarden(s.detail);
    if (
      (!s.r.length && !s.d.length) ||
      (s.k === "mall" && !civic.photos[s.id] && !s.d.some((d) => d.k === "parking"))
    )
      continue;
    // Preserve the hand-painted courtyards and plazas within the central plate.
    if (s.k === "square" && s.p[0] > min[0] && s.p[0] < max[0] && s.p[1] > min[1] && s.p[1] < max[1]) continue;
    viewport.city.save();
    if (s.r.length) viewport.city.clip(s.path, "evenodd");
    const illustrated = s.id === "centro-sur";
    const hasPhoto = !illustrated && civicPhoto(viewport.city, s);
    const tone =
      s.k === "square"
        ? "#cebb973c"
        : s.k === "mall"
          ? illustrated
            ? "#b7ad94c7"
            : "#bdab8b12"
          : "#89a76751";
    viewport.city.fillStyle = hasPhoto ? "#e4dcb018" : tone;
    viewport.city.fill(s.path, "evenodd");
    const features = s.d;
    for (const d of features) {
      if (d.k === "hall") continue;
      if (d.k === "path") {
        if (viewport.camera.z < 0.28) continue;
        viewport.city.lineCap = "round";
        viewport.city.lineJoin = "round";
        viewport.city.lineWidth = d.s === "cycleway" ? 3.1 : 2.2;
        viewport.city.strokeStyle = d.s === "cycleway" ? "#b59673b5" : "#e2d3adb8";
        viewport.city.stroke(d.path);
        continue;
      }
      if (d.k === "parking") {
        viewport.city.fillStyle = illustrated ? "#a19e8e" : "#a19e8e44";
        viewport.city.fill(d.path, "evenodd");
        if (viewport.camera.z > 0.7) {
          viewport.city.save();
          viewport.city.clip(d.path, "evenodd");
          const [x, y, a, l, w] = d.f;
          viewport.city.translate(x, y);
          viewport.city.rotate(a);
          viewport.city.strokeStyle = "#e3ddc79a";
          viewport.city.lineWidth = 0.24;
          viewport.city.beginPath();
          for (let b = -w / 2 + 4; b < w / 2 - 2; b += 15)
            for (let i = -l / 2 + 4; i < l / 2 - 3; i += 3) {
              viewport.city.moveTo(i, b);
              viewport.city.lineTo(i, b + 4.5);
              viewport.city.lineTo(i + 2.8, b + 4.5);
            }
          viewport.city.stroke();
          viewport.city.restore();
        }
      } else if (d.k === "water" || d.k === "swimming_pool") {
        viewport.city.fillStyle = d.k === "water" ? "#649a9bd6" : "#5aa5afe0";
        viewport.city.fill(d.path, "evenodd");
        viewport.city.strokeStyle = d.k === "water" ? "#476f6499" : "#e7e1c5";
        viewport.city.lineWidth = d.k === "water" ? 1.8 : 1;
        viewport.city.stroke(d.path);
        if (d.k === "swimming_pool" && viewport.camera.z > 0.55) {
          viewport.city.save();
          viewport.city.clip(d.path);
          const [x, y, a, l, w] = d.f;
          viewport.city.translate(x, y);
          viewport.city.rotate(a);
          viewport.city.lineWidth = 0.25;
          viewport.city.strokeStyle = "#dbe9d3";
          for (let off = -w / 2 + 2.5; off < w / 2; off += 2.5) {
            viewport.city.beginPath();
            viewport.city.moveTo(-l / 2, off);
            viewport.city.lineTo(l / 2, off);
            viewport.city.stroke();
          }
          viewport.city.restore();
        }
      } else if (d.k === "pitch") {
        viewport.city.fillStyle = /tennis|basketball|volleyball/.test(d.s)
          ? "#ac8061c9"
          : d.s === "baseball"
            ? "#8aa474bf"
            : "#70945fc7";
        viewport.city.fill(d.path, "evenodd");
        if (viewport.camera.z > 0.34) courtLines(d);
      } else if (d.k === "track") {
        viewport.city.strokeStyle = "#b37258d9";
        viewport.city.lineWidth = 2.5;
        viewport.city.stroke(d.path);
      }
    }
    viewport.city.restore();
  }
  viewport.city.restore();
}
function roofShape(r, h) {
  const path2 = new Path2D();
  for (const poly of r)
    for (const ring of poly) {
      const a = ring.map((pt) => cameraPoint(pt, h));
      path2.moveTo(...a[0]);
      for (let i = 1; i < a.length; i++) path2.lineTo(...a[i]);
      path2.closePath();
    }
  return path2;
}
function boxPrism(f, x0, y0, x1, y1, h0, h1, palette) {
  const ring = quad(f, x0, y0, x1, y1),
    low = ring.map((p) => cameraPoint(p, h0)),
    top = ring.map((p) => cameraPoint(p, h1));
  const walls = ring.map((p, i) => [i, (low[i][1] + low[(i + 1) % 4][1]) / 2]).sort((a, b) => a[1] - b[1]);
  for (const [i] of walls) {
    const j = (i + 1) % 4;
    polygon(viewport.city, [low[i], low[j], top[j], top[i]], i % 2 ? palette[1] : palette[0]);
  }
  polygon(viewport.city, top, palette[2]);
  return top;
}
function marketHall(o) {
  const d = o.part,
    s = o.site,
    h = d.h,
    z = viewport.camera.z;
  const perla = s.id === "perla",
    centerSur = s.id === "centro-sur";
  for (const poly of d.r)
    for (let n = 0; n < poly.length; n++) {
      const rr = poly[n],
        clockwise =
          rr.reduce((a, p, i) => {
            const b = rr[(i + 1) % rr.length];
            return a + p[0] * b[1] - p[1] * b[0];
          }, 0) < 0;
      for (let i = 0; i < rr.length; i++) {
        const a = rr[i],
          b = rr[(i + 1) % rr.length],
          ta = cameraPoint(a, h),
          tb = cameraPoint(b, h);
        if ((tb[0] > ta[0] === clockwise) !== n > 0) continue;
        const ga = cameraPoint(a),
          gb = cameraPoint(b),
          w = length(a, b);
        if (w < 0.4) continue;
        viewport.city.save();
        viewport.city.transform((gb[0] - ga[0]) / w, (gb[1] - ga[1]) / w, 0, -rise * z, ga[0], ga[1]);
        const glazing = perla ? "#678080" : centerSur ? "#596d72" : "#708484";
        viewport.city.fillStyle = perla ? "#d7b293" : centerSur ? "#caad82" : "#ccb89a";
        viewport.city.fillRect(0, 0, w, h);
        if (z > 0.44 && w > 8) {
          const bay = perla ? 4.2 : 5.9,
            levels = perla ? 3 : h > 11 ? 2 : 1,
            fh = h / levels;
          for (let floor = 0; floor < levels; floor++) {
            const base = floor * fh;
            viewport.city.fillStyle = glazing;
            viewport.city.fillRect(0, base + 0.55, w, fh * 0.63);
            for (let j = 1; j < w; j += bay) {
              viewport.city.fillStyle = "#e0ceac";
              viewport.city.fillRect(j, base + 0.4, perla ? 0.32 : 0.48, fh * 0.78);
            }
            viewport.city.fillStyle = perla ? "#9b735d" : "#a39170";
            viewport.city.fillRect(0, base + fh * 0.78, w, fh * 0.1);
            viewport.city.fillStyle = "#f5e4bc";
            viewport.city.fillRect(0, base + fh * 0.9, w, fh * 0.1);
          }
        }
        if (tb[1] < ta[1]) {
          viewport.city.fillStyle = "#2c393b30";
          viewport.city.fillRect(0, 0, w, h);
        }
        viewport.city.restore();
      }
    }
  const top = roofShape(d.r, h);
  viewport.city.fillStyle = perla ? "#cec7b6" : centerSur ? "#d6c9ac" : "#c9c1ad";
  viewport.city.fill(top, "evenodd");
  viewport.city.save();
  viewport.city.clip(top, "evenodd");
  if (!centerSur && civicPhotoFor(s.id)?.naturalWidth) {
    groundTransform(viewport.city);
    const [dx, dy] = inversePlane(0, -h * rise);
    viewport.city.translate(dx, dy);
    civicPhoto(viewport.city, s);
  } else {
    const [x, y, angle, l, w] = d.f;
    groundTransform(viewport.city);
    const [dx, dy] = inversePlane(0, -h * rise);
    viewport.city.translate(dx + x, dy + y);
    viewport.city.rotate(angle);
    if (centerSur) {
      const panel = 24;
      for (let y = -w / 2; y < w / 2; y += panel) {
        viewport.city.fillStyle = Math.round((y + w / 2) / panel) % 2 ? "#d7cbb5" : "#c4bca9";
        viewport.city.fillRect(-l / 2, y, l, panel - 0.3);
      }
      for (let x = -l / 2 + 9; x < l / 2; x += 20) {
        viewport.city.strokeStyle = "#a69f8c";
        viewport.city.lineWidth = 0.5;
        viewport.city.beginPath();
        viewport.city.moveTo(x, -w / 2);
        viewport.city.lineTo(x, w / 2);
        viewport.city.stroke();
      }
      if (l > 45 && w > 20) {
        for (let x = -l * 0.36; x < l * 0.4; x += l * 0.22) {
          viewport.city.fillStyle = "#a09c883d";
          viewport.city.fillRect(x + 1, -w * 0.13 + 1, 5, 8);
          viewport.city.fillStyle = "#eee3c9";
          viewport.city.fillRect(x, -w * 0.13, 5, 8);
          viewport.city.fillStyle = "#8b9995";
          viewport.city.fillRect(x + 0.8, -w * 0.13 + 0.8, 3.4, 6.4);
        }
      }
    }
    viewport.city.strokeStyle = "#eee6d299";
    viewport.city.lineWidth = 0.46;
    for (let off = -w / 2; off <= w / 2; off += 3.5) {
      viewport.city.beginPath();
      viewport.city.moveTo(-l / 2, off);
      viewport.city.lineTo(l / 2, off);
      viewport.city.stroke();
    }
  }
  viewport.city.restore();
  viewport.city.strokeStyle = "#f7e8cc";
  viewport.city.lineWidth = Math.min(2.8, Math.max(0.56, z * 0.65));
  viewport.city.stroke(top);
}
function stationArchitecture(o) {
  const f = o.f,
    half = o.l / 2,
    w = o.w / 2,
    z = viewport.camera.z,
    color = transitGroups[o.g].color;
  const at = (x, y, h = 0) => cameraPoint(byFrame(f, x, y), h);
  const beam = (a, b, c, th = 0.21) => segment(viewport.city, at(...a), at(...b), c, Math.max(0.46, z * th));
  const slab = (a, b, c, d, low, high, palette) => boxPrism(f, a, b, c, d, low, high, palette);
  const face = (v, c) =>
    polygon(
      viewport.city,
      v.map((p) => at(...p)),
      c,
    );
  const metal = ["#697b79", "#8d9c93", "#b8c0af"],
    stone = ["#b3a58c", "#968d7b", "#e0d5bc"];
  if (o.k === "sign" || o.k === "access") {
    if (o.k === "access" && o.glass) {
      slab(-half, -w, half, w, 0, 0.55, stone);
      const front = plane(byFrame(f, 0, 1))[1] > plane(o.p)[1] ? 1 : -1;
      for (const side of [-1, 1]) {
        const y = side * w;
        face(
          [
            [-half, y, 0.5],
            [half, y, 0.5],
            [half, y, 3.7],
            [-half, y, 3.7],
          ],
          side === front ? "#6c9391d9" : "#809d96c2",
        );
        for (let x = -half; x < half; x += 2.0) {
          beam([x, y, 0.48], [x, y, 3.7], "#ccd6c9", 0.12);
        }
      }
      for (let x = -half + 0.65; x < half - 0.65; x += 1.7) {
        beam([x, -w, 3.7], [x, w, 3.7], "#d1dbd0", 0.17);
      }
      face(
        [
          [-half, -w, 3.74],
          [half, -w, 3.74],
          [half, w, 3.74],
          [-half, w, 3.74],
        ],
        "#a4bcb6d9",
      );
      for (const y of [-w, 0, w]) beam([-half, y, 3.81], [half, y, 3.81], "#e6e6d6", 0.17);
      for (let x = -half; x <= half; x += 2.25) beam([x, -w, 3.81], [x, w, 3.81], "#d6d9c8", 0.12);
    } else if (o.k === "access") {
      slab(-half, -w, half, w, 0.08, 0.32, stone);
      face(
        [
          [-half + 0.4, -w + 0.25, 0.38],
          [half - 0.35, -w + 0.25, 0.38],
          [half - 0.35, w - 0.25, 0.38],
          [-half + 0.4, w - 0.25, 0.38],
        ],
        "#4c514c",
      );
      for (let x = -half + 0.5; x < half - 0.35; x += 0.67)
        beam([x, -w + 0.3, 0.42], [x, w - 0.3, 0.42], "#d9c8a88f", 0.18);
      for (const side of [-1, 1]) {
        beam([-half, side * w, 1.15], [half, side * w, 1.15], "#6b7163", 0.16);
        for (let x = -half; x <= half; x += 2.1)
          beam([x, side * w, 0.32], [x, side * w, 1.13], "#8f9587", 0.15);
      }
      if (z > 0.55) slab(-half + 0.2, -w, -half + 1.6, w, 1.9, 2.28, metal);
    }
    const x = -half - 0.6;
    slab(x - 0.25, -w - 0.24, x + 0.25, -w + 0.22, 0, 3.65, metal);
    slab(x - 0.6, -w - 0.32, x + 0.6, -w + 0.32, 2.1, 3.78, [color, color, "#f5e6c5"]);
    if (z > 1) {
      const [sx, sy] = at(x, -w, 3.1);
      viewport.city.fillStyle = "#fff6d9";
      viewport.city.font = "bold " + Math.max(4, 1.24 * z) + "px sans-serif";
      viewport.city.textAlign = "center";
      viewport.city.fillText(o.g.startsWith("L") ? "T" : "M", sx, sy);
    }
    return;
  }
  const bus = o.k === "brt" || o.k === "shelter",
    shelter = o.k === "shelter",
    lift = o.z,
    top = lift + (shelter ? 3.1 : bus ? 4.6 : o.k === "viaduct" ? 9.1 : 6.5);
  const pl = lift + (bus ? 0.42 : 0.82),
    near = plane(byFrame(f, 0, 1))[1] > plane(o.p)[1] ? 1 : -1;
  if (o.k === "viaduct") {
    if (o.deck.length) {
      const topDeck = roofShape(o.deck, lift - 0.22);
      viewport.city.fillStyle = "#bcbaa5";
      viewport.city.fill(topDeck, "evenodd");
      viewport.city.strokeStyle = "#e3d9bd";
      viewport.city.lineWidth = Math.max(0.6, z * 0.31);
      viewport.city.stroke(topDeck);
    }
    for (let x = -half + 8; x < half; x += 23) {
      slab(x - 1.1, -1.45, x + 1.1, 1.45, 0, lift - 0.5, stone);
      slab(x - 1.5, -w * 0.73, x + 1.5, w * 0.73, lift - 1.4, lift - 0.6, stone);
    }
  }
  slab(-half, -w, half, w, Math.max(0, lift - 0.75), pl, stone);
  platformDetails(o, at, pl, w, half);
  const roofW = w * (shelter ? 1.2 : 0.96),
    roofL = half * (shelter ? 0.99 : 0.95);
  const hTop = bus ? top + Math.min(1.35, w * 0.3) : top + Math.min(3.6, w * 0.31);
  for (let x = -roofL + 1.1; x < roofL; x += shelter ? 3.4 : bus ? 7.5 : 10.6) {
    for (const side of [-1, 1]) {
      beam(
        [x, w * side * 0.71, pl],
        [x, w * side * 0.71, top],
        side === near ? "#657773" : "#87948b",
        bus ? 0.27 : 0.4,
      );
      if (!bus) beam([x, w * side * 0.71, top - 1.5], [x, w * side * 0.96, top], "#8b998f", 0.22);
    }
  }
  const sheathing = bus
    ? ["#9baaaa", "#b7c7c1", "#dbe2d3", "#d3dacc"]
    : ["#9faeb0", "#bac8c6", "#e3e6d9", "#cdd8d1"];
  const steps = bus ? 4 : 8,
    roofH = (y) => top + (hTop - top) * (1 - Math.pow(y / roofW, 2));
  for (const [left, right] of bus ? canopySections(o) : [[-roofL, roofL]]) {
    for (let j = 0; j < steps; j++) {
      const a = near * (-roofW + (2 * roofW * j) / steps),
        b = near * (-roofW + (2 * roofW * (j + 1)) / steps);
      face(
        [
          [left, a, roofH(a)],
          [right, a, roofH(a)],
          [right, b, roofH(b)],
          [left, b, roofH(b)],
        ],
        sheathing[Math.min(3, Math.floor((j / steps) * 4))],
      );
      materialFace(
        viewport.city,
        at(left, a, roofH(a)),
        at(right, a, roofH(a)),
        at(left, b, roofH(b)),
        [2, 2 + (j * 249) / steps, 379, 249 / steps],
        0.65,
        Math.max(1, Math.round((right - left) / 14)),
      );
    }
    if (!shelter) {
      for (let x = left + 2; x < right; x += bus ? 4.8 : 7.8) {
        for (let j = 0; j < steps; j++) {
          const a = -roofW + (2 * roofW * j) / steps,
            b = -roofW + (2 * roofW * (j + 1)) / steps;
          beam([x, a, roofH(a) + 0.04], [x, b, roofH(b) + 0.04], "#81939781", 0.15);
        }
      }
      if (!bus) {
        const sy = near * roofW * 0.17,
          ey = near * roofW * 0.44;
        for (let x = left + 3; x + 4 < right; x += 10)
          face(
            [
              [x, sy, roofH(sy) + 0.05],
              [x + 5, sy, roofH(sy) + 0.05],
              [x + 5, ey, roofH(ey) + 0.05],
              [x, ey, roofH(ey) + 0.05],
            ],
            "#93b1b3",
          );
      }
    }
    face(
      [
        [left, near * roofW, top],
        [right, near * roofW, top],
        [right, near * roofW, top - 0.46],
        [left, near * roofW, top - 0.46],
      ],
      color,
    );
  }
  if (o.k === "viaduct") {
    const outside = near * w * 0.97,
      base = pl + 0.45,
      eave = top - 0.4;
    face(
      [
        [-roofL, outside, base],
        [roofL, outside, base],
        [roofL, outside, eave],
        [-roofL, outside, eave],
      ],
      "#3f5152",
    );
    for (let x = -roofL + 1; x < roofL - 1; x += 3.2) {
      const end = Math.min(x + 2.95, roofL - 0.25);
      face(
        [
          [x, outside, base + 1.35],
          [end, outside, base + 1.35],
          [end, outside, eave - 1.3],
          [x, outside, eave - 1.3],
        ],
        Math.abs(Math.floor(x * 2)) % 3 ? "#86a6a2" : "#9cbbb5",
      );
    }
    for (const end of [-1, 1]) {
      const start = end * roofL,
        inner = end * roofL * 0.62;
      face(
        [
          [start, outside, base],
          [inner, outside, base],
          [inner, outside, eave],
          [start, outside, eave],
        ],
        "#363e40",
      );
    }
    // Station name painted on the dark end panel, parallel to the real platform.
    if (z > 1) {
      const x0 = -roofL * 0.96,
        x1 = -roofL * 0.66,
        a = at(x0, outside, base + 3.2),
        b = at(x1, outside, base + 3.2);
      const start = a[0] <= b[0] ? a : b,
        finish = a[0] <= b[0] ? b : a,
        dx = finish[0] - start[0];
      if (dx > 14) {
        viewport.city.save();
        viewport.city.transform(1, (finish[1] - start[1]) / dx, 0, 1, start[0], start[1]);
        viewport.city.font = "600 " + Math.max(4, 1.55 * z) + "px sans-serif";
        viewport.city.textAlign = "left";
        viewport.city.fillStyle = "#f7f4df";
        viewport.city.fillText(o.n.toLocaleUpperCase("es"), 0, 0, dx);
        viewport.city.restore();
      }
    }
  }
  if (bus && !shelter && z > 0.65) {
    for (let x = -roofL + 1; x < roofL - 2; x += 6.0) {
      face(
        [
          [x, near * w * 0.82, pl + 0.27],
          [x + 4.7, near * w * 0.82, pl + 0.27],
          [x + 4.7, near * w * 0.82, top - 1.0],
          [x, near * w * 0.82, top - 1],
        ],
        "#819c9f8a",
      );
      materialFace(
        viewport.city,
        at(x, near * w * 0.82, top - 1),
        at(x + 4.7, near * w * 0.82, top - 1),
        at(x, near * w * 0.82, pl + 0.27),
        [391, 12, 368, 236],
        0.55,
      );
      beam([x, near * w * 0.82, pl], [x, near * w * 0.82, top - 0.5], "#cdd5c4", 0.18);
    }
  }
}
function civicObject(o) {
  if (o.type === "edge") edgeHouse(o);
  else if (o.type === "hall") marketHall(o);
  else if (o.type === "crown") {
    const [x, y] = cameraPoint(o.p),
      w = o.size * viewport.camera.z,
      img = metPictures.laurel;
    if (img?.naturalWidth)
      viewport.city.drawImage(
        img,
        x - w / 2,
        y - (w * img.height) / img.width,
        w,
        (w * img.height) / img.width,
      );
  } else {
    viewport.city.save();
    stationArchitecture(o.station);
    viewport.city.restore();
  }
}
function civicTrees() {
  const s = sitesById.get("metropolitano");
  if (!s || !nearSites.includes(s) || viewport.camera.z < 0.27) return [];
  const view = visibleBox(20);
  return (civic.crowns || [])
    .filter(([x, y]) => x >= view[0] && x <= view[2] && y >= view[1] && y <= view[3])
    .map(([x, y, size]) => ({
      type: "crown",
      p: [x, y],
      size,
      depth: plane([x, y])[1],
    }));
}
function outsideCivic() {
  const [l, b, r, t] = visibleBox(),
    radius = coverage.surroundingsMetres;
  if (
    [
      [l, b],
      [l, t],
      [r, b],
      [r, t],
    ].every((p) => length(p, metroOrigin) < radius)
  )
    return;
  viewport.city.save();
  screenTransform(viewport.city);
  viewport.city.beginPath();
  viewport.city.rect(0, 0, viewport.width, viewport.height);
  const [x, y] = cameraPoint(metroOrigin);
  viewport.city.ellipse(x, y, radius * viewport.camera.z, radius * viewport.camera.z * tilt, 0, 0, Math.PI * 2);
  viewport.city.clip("evenodd");
  const edge = edgeGround();
  drawCivicGround();
  if (viewport.camera.z >= 0.92) drawTrackBeds();
  for (const o of [...edge, ...physicalObjects, ...civicTrees()].sort((a, b) => a.depth - b.depth))
    civicObject(o);
  viewport.city.restore();
}
function replacesBuilding(m) {
  if (!physicalObjects.length) return false;
  return physicalObjects.some((o) => {
    if ((o.station && ["shelter", "access", "sign"].includes(o.station.k)) || !overlapsView(o.b, m.b))
      return false;
    if (inPoly(m.mid, o.r)) return true;
    if (!m.rings?.length) return false;
    const ring = m.rings[0],
      area = (m.b[2] - m.b[0]) * (m.b[3] - m.b[1]);
    if (area > (o.b[2] - o.b[0]) * (o.b[3] - o.b[1]) * 2.4) return false;
    let covered = 0;
    for (const p of ring) if (inPoly(p, o.r)) covered++;
    return covered >= ring.length * 0.36 || (inRing(...o.p, ring) && covered > 0);
  });
}
function historicStations() {
  if (viewport.camera.z < 0.37) return;
  for (const o of nearStations) {
    const [x, y] = o.p;
    if (x < min[0] || x > max[0] || y < min[1] || y > max[1]) continue;
    civicObject(o);
  }
}
let edgeCells;
const edgeColors = ["#c7b99f", "#bfada2", "#ceb99d", "#adada3", "#b8ac99", "#c3b4a1", "#d0b8a1"];
function primeEdgeCell(cell) {
  if (cell.paths) return;
  cell.paths = new Map();
  cell.land = new Map();
  for (const [w, pts] of cell.r) {
    if (!cell.paths.has(w)) cell.paths.set(w, new Path2D());
    const d = cell.paths.get(w);
    d.moveTo(...pts[0]);
    for (let i = 1; i < pts.length; i++) d.lineTo(...pts[i]);
  }
  for (const [k, r] of cell.g) {
    if (!cell.land.has(k)) cell.land.set(k, new Path2D());
    cell.land.get(k).addPath(ringPath(r));
  }
  cell.building = cell.b.map(([r, h, p]) => ({
    type: "edge",
    p,
    r,
    h,
    b: boxOf(r, p),
    depth: plane(p)[1],
    seed: Math.abs(Math.round(p[0] * 7 + p[1] * 3)),
  }));
}
function edgeGround() {
  const [l, b, r, t] = visibleBox(300),
    z = viewport.camera.z,
    objs = [];
  const nearPark = l < -7500 && r > -13700 && b < 2600 && t > -3500;
  const im = nearPark && metPictures[z < 0.65 ? "mini-entorno-parque" : "entorno-parque"];
  if (im?.naturalWidth) {
    viewport.city.save();
    groundTransform(viewport.city);
    viewport.city.scale(1, -1);
    viewport.city.drawImage(im, -13700, -2600, 6200, 6100);
    viewport.city.restore();
  }
  if (z < 0.22) return [];
  const cells = [];
  for (let i = Math.floor(l / 512) - 1; i <= Math.floor(r / 512) + 1; i++)
    for (let j = Math.floor(b / 512) - 1; j <= Math.floor(t / 512) + 1; j++) {
      const cell = edgeCells.get(i + "_" + j) || localGroups.get(i, j)?.edge;
      if (cell) {
        primeEdgeCell(cell);
        cells.push(cell);
      }
    }
  viewport.city.save();
  groundTransform(viewport.city);
  viewport.city.lineJoin = "round";
  viewport.city.lineCap = "round";
  for (const cell of cells)
    for (const [k, path] of cell.land) {
      viewport.city.fillStyle = k === "water" ? "#83a7a6b3" : k === "pitch" ? "#86a07199" : "#86a07657";
      viewport.city.fill(path, "evenodd");
    }
  for (const back of [true, false])
    for (const cell of cells)
      for (const [w, path] of cell.paths) {
        viewport.city.strokeStyle = back ? "#d4c6aa" : w < 3.5 ? "#d8caa9" : w < 8 ? "#96958a" : "#828888";
        viewport.city.lineWidth = w + (back ? (w > 8 ? 1.8 : 0.8) : 0);
        viewport.city.stroke(path);
      }
  viewport.city.restore();
  for (const cell of cells)
    for (const o of cell.building) {
      if (
        !overlapsView(o.b, [l, b, r, t]) ||
        replacesBuilding({
          mid: o.p,
          rings: o.r[0],
          b: o.b,
        })
      )
        continue;
      objs.push(o);
    }
  return objs;
}
function edgeHouse(o) {
  const z = viewport.camera.z,
    roof = roofShape(o.r, o.h),
    color = edgeColors[o.seed % edgeColors.length];
  for (const poly of o.r) {
    const rr = poly[0],
      wind =
        rr.reduce((a, p, i) => {
          const b = rr[(i + 1) % rr.length];
          return a + p[0] * b[1] - p[1] * b[0];
        }, 0) > 0;
    for (let i = 0; i < rr.length; i++) {
      const a = rr[i],
        b = rr[(i + 1) % rr.length],
        ta = cameraPoint(a, o.h),
        tb = cameraPoint(b, o.h);
      if (tb[0] > ta[0] !== wind) continue;
      const ga = cameraPoint(a),
        gb = cameraPoint(b);
      polygon(viewport.city, [ga, gb, tb, ta], tb[1] > ta[1] ? "#baaa8e" : "#9b9987");
      const len = length(a, b);
      if (z > 1.1 && len > 4 && o.h > 3.4 && Math.abs(gb[0] - ga[0]) > 6) {
        viewport.city.save();
        viewport.city.transform((gb[0] - ga[0]) / len, (gb[1] - ga[1]) / len, 0, -z * rise, ga[0], ga[1]);
        viewport.city.fillStyle = "#697973";
        const step = len > 60 ? 7 : 4;
        for (let x = 1.5; x < len - 1.4; x += step)
          for (let y = 1.3; y < Math.min(o.h - 1, 18); y += 3.3) viewport.city.fillRect(x, y, step * 0.37, 1.2);
        viewport.city.restore();
      }
    }
  }
  viewport.city.fillStyle = color;
  viewport.city.fill(roof, "evenodd");
  viewport.city.strokeStyle = "#e3d8bd";
  viewport.city.lineWidth = Math.max(0.36, z * 0.3);
  viewport.city.stroke(roof);
}
function pickStation(s) {
  const owned = [...(s.models || [])];
  if (!owned.length) return null;
  return owned.sort(
    (a, b) =>
      Number(!!b.glass) - Number(!!a.glass) ||
      Number(b.source === "huella") - Number(a.source === "huella") ||
      length(a.p, s.p) - length(b.p, s.p),
  )[0];
}
function stationSubtitle(s, o) {
  const lines = [...s.groups]
    .map((k) => (k.startsWith("L") ? "Mi Tren " + k : transitGroups[k].name))
    .join(" · ");
  const part = {
    access: "Acceso subterráneo",
    viaduct: "Estación elevada",
    brt: "Estación de autobús",
    rail: "Estación de superficie",
    shelter: "Parada",
    sign: "Estación subterránea",
  }[o?.k];
  return part ? lines + " · " + part : lines;
}
function visitStationModel(s, o = pickStation(s)) {
  closePanel();
  stopTour();
  updateSelection(null);
  transitState.networkWide = true;
  civicState.stationFocus = s;
  transitState.chosenGroup = null;
  viewport.zoomMin = Math.min(viewport.zoomMin, networkFloor());
  const pos = o ? o.p : s.p;
  const [x, y] = plane(pos, o ? o.z + 1 : 0),
    span = o ? Math.max(o.l, 22) : 70;
  const z = clamp(Math.min((viewport.width * 0.7) / (span + 34), viewport.height / 115), 2.05, 4.35);
  glide({
    x,
    y: y - 3,
    z,
  });
  showTip(s.name, stationSubtitle(s, o));
  if (!transitState.showStops) {
    transitState.showStops = true;
    document.querySelector("#stop-layer").setAttribute("aria-pressed", "true");
  }
}
function visitCivicSite(s) {
  stopTour();
  closePanel();
  updateSelection(null);
  civicState.civicFocus = s;
  transitState.chosenGroup = null;
  const [l, b, r, t] = s.box,
    wide =
      [l, b, r, t].every(Number.isFinite) &&
      [
        [l, b],
        [l, t],
        [r, b],
        [r, t],
      ].some((p) => length(p, metroOrigin) > regionRadius - 250);
  if (wide) {
    transitState.networkWide = true;
    viewport.zoomMin = Math.min(viewport.zoomMin, networkFloor());
  } else enterCity();
  civicState.civicFocus = s;
  const corners = s.r.length ? s.r.flat(2).map((p) => plane(p)) : [plane(s.p)];
  const box = outlineBounds(corners),
    z = clamp(
      Math.min(
        (viewport.width * 0.74) / Math.max(75, box[2] - box[0] + 20),
        (viewport.height * 0.68) / Math.max(70, box[3] - box[1] + 28),
      ),
      0.19,
      3.2,
    );
  glide({
    x: (box[0] + box[2]) / 2,
    y: (box[1] + box[3]) / 2 - 3,
    z,
  });
  document.querySelector("#place-picker").value = "rec:" + s.id;
  showTip(s.n, civicKinds[s.k]);
}
function inCoveredStation(p, group) {
  if (viewport.camera.z < 0.75 || !transitState.showStops) return false;
  return nearStations.some(
    ({ station: o, b, r }) =>
      o.g === group &&
      o.k !== "access" &&
      o.k !== "shelter" &&
      o.k !== "sign" &&
      p[0] >= b[0] &&
      p[0] <= b[2] &&
      p[1] >= b[1] &&
      p[1] <= b[3] &&
      inPoly(p, o.cover),
  );
}
function civicNames() {
  const z = viewport.camera.z;
  if (
    z < 0.1 ||
    (transitState.networkWide && z < 0.17) ||
    document.querySelector("#names").getAttribute("aria-pressed") === "false"
  )
    return;
  const entries = [];
  for (const s of nearSites) {
    const marked = s === civicState.civicFocus;
    const selected = scene.metroPlaces[viewport.selected];
    if (!marked && selected && length(s.p, selected.point) < (viewport.selected === "jalisco" ? 125 : 42))
      continue;
    if (
      !marked &&
      ((!s.star && z < 1.0) || (s.k === "square" && z < 1.7) || (s.k === "park" && !s.star && z < 1.35))
    )
      continue;
    if (!marked && s.p[0] > min[0] && s.p[0] < max[0] && s.p[1] > min[1] && s.p[1] < max[1]) continue;
    entries.push({
      obj: s,
      p: s.p,
      n: s.id === "perla" ? "La Perla" : s.n,
      h: s.k === "mall" ? 16 : 2,
      priority: marked ? 9 : s.star ? 5 : 2,
      tone: civicColors[s.k],
    });
  }
  if (transitState.showStops && z > 0.62)
    for (const stop of networkStations) {
      if (platformState.boardingFocus && stop.models?.has(platformState.boardingFocus)) continue;
      const o = pickStation(stop);
      if (!o || !areaOnScreen(o.p, 65)) continue;
      const focused = stop === civicState.stationFocus;
      if (!focused && z < 1.15 && stop.groups.size < 2) continue;
      if (!transitState.networkWide && length(o.p, metroOrigin) > regionRadius) continue;
      entries.push({
        obj: stop,
        model: o,
        n: stop.name,
        p: o.p,
        h: o.z + (o.k === "access" ? 5.7 : 9),
        priority: focused ? 10 : stop.groups.size > 1 ? 6 : 3,
        tone: transitGroups[o.g].color,
        code: o.g,
      });
    }
  entries.sort(
    (a, b) =>
      b.priority - a.priority ||
      length(cameraPoint(a.p), [viewport.width / 2, viewport.height / 2]) -
        length(cameraPoint(b.p), [viewport.width / 2, viewport.height / 2]),
  );
  const mapRect = frame.getBoundingClientRect(),
    blocks = [];
  for (const el of frame.querySelectorAll(
    ".map-tag:not([hidden]),.atlas-bar,.atlas-pane:not([hidden]),.map-tools,.sim-controls,.map-locator,#map-tip:not([hidden])",
  )) {
    if (el.closest("[hidden]")) continue;
    const b = el.getBoundingClientRect();
    blocks.push([b.left - mapRect.left, b.top - mapRect.top, b.right - mapRect.left, b.bottom - mapRect.top]);
  }
  viewport.city.save();
  viewport.city.font = "600 " + (viewport.width < 600 ? 10.5 : 11.5) + 'px "DM Sans", sans-serif';
  viewport.city.textAlign = "left";
  viewport.city.textBaseline = "middle";
  for (const item of entries) {
    const [px, py] = cameraPoint(item.p, item.h);
    if (px < 0 || px > viewport.width || py < 8 || py > viewport.height) continue;
    const textWidth = viewport.city.measureText(item.n).width,
      badge = item.code ? viewport.city.measureText(item.code).width + 8 : 5;
    const w = textWidth + badge + 12,
      h = 18;
    for (const side of [0, 1, -1]) {
      const x = Math.max(4, Math.min(viewport.width - w - 4, px - w / 2 + side * (w * 0.54 + 4))),
        y = py - h - 4;
      if (
        y < 3 ||
        y + h > viewport.height - 3 ||
        blocks.some((b) => x < b[2] + 5 && x + w > b[0] - 5 && y < b[3] + 3 && y + h > b[1] - 3)
      )
        continue;
      viewport.city.fillStyle = "#fff8e9f2";
      viewport.city.beginPath();
      viewport.city.roundRect(x, y, w, h, 3);
      viewport.city.fill();
      viewport.city.fillStyle = item.tone;
      viewport.city.beginPath();
      viewport.city.roundRect(x, y, badge, h, [3, 0, 0, 3]);
      viewport.city.fill();
      if (item.code) {
        viewport.city.fillStyle = "#fff9e9";
        viewport.city.fillText(item.code, x + 4, y + h / 2);
      }
      viewport.city.fillStyle = "#373b2e";
      viewport.city.fillText(item.n, x + badge + 5, y + h / 2);
      const box = [x, y, x + w, y + h];
      blocks.push(box);
      localHits.push({
        ...item,
        box,
      });
      break;
    }
  }
  viewport.city.restore();
}
function civicClick(mx, my) {
  const label = localHits.findLast((v) => mx >= v.box[0] && mx <= v.box[2] && my >= v.box[1] && my <= v.box[3]);
  if (label) {
    if (label.model) visitStationModel(label.obj, label.model);
    else visitCivicSite(label.obj);
    return true;
  }
  if (hitShrine(mx, my)) {
    focusPlace("martires");
    return true;
  }
  if (viewport.camera.z < 0.26) return viewport.selected === "ciudad-del-sol" && visitUniversityAt(mx, my);
  const u = viewport.camera.x + (mx - viewport.width / 2) / viewport.camera.z;
  const pointAt = (h) =>
    inversePlane(
      u,
      terrainPickV(u, viewport.camera.y + (my - viewport.height / 2) / viewport.camera.z + h * rise),
    );
  for (const q of [...physicalObjects].sort((a, b) => b.depth - a.depth)) {
    if (q.type === "station") {
      const o = q.station;
      if ([o.z + 3, o.z + 7, o.z].some((h) => inPoly(pointAt(h), q.r))) {
        const st = [...(o.stops || [])][0];
        if (st) {
          visitStationModel(st, o);
          return true;
        }
      }
    } else if (q.type === "hall" && inPoly(pointAt(q.part.h), q.r)) {
      visitCivicSite(q.site);
      return true;
    }
  }
  if (visitUniversityAt(mx, my)) return true;
  const p = pointAt(0),
    s = nearSites
      .filter((s) => s.r.length && inPoly(p, s.r))
      .sort(
        (a, b) =>
          Number(b.star || 0) - Number(a.star || 0) ||
          (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]) - (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]),
      )[0];
  if (s) {
    visitCivicSite(s);
    return true;
  }
  return false;
}

export function initCivicState() {
  civic = scene.civic;
  civicSites = civic.sites;
  sitesById = new Map(civicSites.map((s) => [s.id, s]));
  stationModels = civic.stations.models;
  modelsByStop = new Map();
  civicState.civicFocus = null;
  civicState.stationFocus = null;
  for (const s of civicSites) {
    if (s.id === "r15777069") s.n = "Rotonda de los Jaliscienses Ilustres";
    s.path = ringPath(s.r);
    s.box = boxOf(s.r, s.p);
    for (const d of s.d) {
      prepareDetail(d);
      if (d.k === "hall") {
        const p = d.f.slice(0, 2);
        allCivicObjects.push({
          type: "hall",
          part: d,
          site: s,
          p,
          r: d.r,
          b: boxOf(d.r, p),
          depth: plane(p)[1],
        });
      }
    }
  }
  for (const o of stationModels) {
    o.f = [...o.p, o.a, o.l, o.w];
    o.cover = [[quad(o.f, -o.l * 0.47, -o.w * 0.48, o.l * 0.47, o.w * 0.48)]];
    o.outline = o.deck.length ? o.deck : [[quad(o.f, -o.l / 2, -o.w / 2, o.l / 2, o.w / 2)]];
    const bounds = boxOf(o.outline, o.p);
    allCivicObjects.push({
      type: "station",
      station: o,
      p: o.p,
      r: o.outline,
      b: bounds,
      depth: plane(o.p)[1],
    });
  }
  for (const t of transitTracks)
    for (const [m, , , sid] of t.table) {
      if (modelsByStop.has(sid)) continue;
      const [name, x, y] = subwayStops[sid],
        key = foldStationName(name);
      const stop = (stationIndex.get(key) || []).find((s) => length(s.p, [x, y]) < 200);
      if (!stop) continue;
      const arr = (civic.stations.byStop[sid] || []).map((i) => stationModels[i]);
      modelsByStop.set(sid, arr);
      for (const o of arr) {
        (stop.models ??= new Set()).add(o);
        (o.stops ??= new Set()).add(stop);
      }
    }
  edgeCells = new Map(Object.entries(civic.edge || {}));
}

export {
  boxPrism,
  byFrame,
  civicClick,
  civicKinds,
  civicNames,
  civicObject,
  civicSites,
  civicState,
  civicTrees,
  civicView,
  drawCivicGround,
  foldStationName,
  historicStations,
  inCoveredStation,
  inPoly,
  modelsByStop,
  nearStations,
  outsideCivic,
  overlapsView,
  physicalObjects,
  replacesBuilding,
  ringPath,
  sitesById,
  visitCivicSite,
  visitStationModel,
};
