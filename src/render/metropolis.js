import {
  regionImage,
  loadPicture,
  inRing,
  metro,
  metroCell,
  metroCells,
  metroClip,
  placeRaster,
  pointsAt,
  roadWidths,
  tileState,
  visibleBox,
} from "../tiles/metropolis.js";
import { clamp, plane, scene, viewport } from "../core/viewport.js";
import { touchesOuterGround } from "../places/overlays.js";
import { drawPanoramaTiles } from "./panorama.js";
import { drawLazaroCardenas, placeInView, replacedByLandmark, universityImage } from "../places/venues.js";
import { cameraPoint, groundTransform, max, min, path, screenTransform } from "./geometry.js";
import {
  areaOnScreen,
  buildingState,
  drawTesoroTerrain,
  metroBuilding,
  metroTree,
  shrineShadow,
} from "./architecture.js";
import { drawTerrainPhotos } from "../places/overlays.js";
import {
  civicObject,
  civicTrees,
  drawCivicGround,
  physicalObjects,
  replacesBuilding,
} from "../places/civic.js";
import { drawTrackBeds } from "../mobility/transit.js";
import { drawGrades, matuteCentre, matuteTowers } from "./crossings.js";

let valleyOverview;
function regionalBase() {
  tileState.metroTick++;
  viewport.city.save();
  const z = viewport.camera.z,
    pointBox = visibleBox(),
    cull = visibleBox(240);
  const close = z >= 0.92 && !viewport.fastTransit;
  const heroes = Object.entries(scene.metroPlaces).filter(
    ([key, p]) => metro.plates[key] && placeInView(key, p),
  );
  const isCore =
    pointBox[0] > min[0] + 8 &&
    pointBox[1] > min[1] + 8 &&
    pointBox[2] < max[0] - 8 &&
    pointBox[3] < max[1] - 8;
  // At street scale the orthophoto and buildings cover the panorama; medium tiles take over above 0.32.
  if (!viewport.baking) {
    const base = regionImage();
    const outer = !isCore && touchesOuterGround();
    if (outer && z <= 0.55 && !viewport.fastTransit) {
      valleyOverview ??= loadPicture(metro.valleyOverview);
      placeRaster(valleyOverview, [-25080, -16330, 51200, 33600]);
    }
    viewport.city.save();
    metroClip(viewport.city);
    placeRaster(base, [-10680, -6730, 5368 / 0.256, 3540 / 0.256]);
    viewport.city.restore();
    if (!isCore) {
      drawPanoramaTiles("valley");
      if (outer) drawPanoramaTiles("outer");
      viewport.city.save();
      metroClip(viewport.city);
      drawPanoramaTiles();
      viewport.city.restore();
    }
  }
  const cells = [];
  let objects = [];
  if (close && !isCore) {
    for (let i = Math.floor(cull[0] / 512); i <= Math.floor(cull[2] / 512); i++)
      for (let j = Math.floor(cull[1] / 512); j <= Math.floor(cull[3] / 512); j++) {
        const c = metroCell(i, j);
        if (c) cells.push(c);
      }
  }
  if (!close) {
    drawTesoroTerrain();
    drawTerrainPhotos(false);
  }
  const transitioning = close && !isCore && z < 1.3;
  if (transitioning) {
    // The geographic transit overlay is drawn after both scales.
    for (const [key] of heroes) placeRaster(universityImage(key), metro.plates[key]);
    buildingState.transitionCanvas ??= document.createElement("canvas");
    if (buildingState.transitionCanvas.width !== viewport.cityCanvas.width)
      buildingState.transitionCanvas.width = viewport.cityCanvas.width;
    if (buildingState.transitionCanvas.height !== viewport.cityCanvas.height)
      buildingState.transitionCanvas.height = viewport.cityCanvas.height;
    buildingState.transitionCanvas.getContext("2d").drawImage(viewport.cityCanvas, 0, 0);
  }
  if (!close) drawCivicGround();
  if (close && !isCore) {
    groundTransform(viewport.city);
    viewport.city.save();
    viewport.city.scale(1, -1);
    for (const c of cells)
      if (c.ready && c.photo?.naturalWidth)
        viewport.city.drawImage(c.photo, c.i * 512, -(c.j + 1) * 512, 512.15, 512.15);
    viewport.city.restore();
    drawTesoroTerrain();
    drawTerrainPhotos(false);
    viewport.city.lineJoin = "round";
    viewport.city.lineCap = "round";
    const byType = roadWidths.map(() => []);
    for (const c of cells) if (c.ready) for (const [pts, t] of c.roads) byType[t].push(pts);
    // Draw continuous asphalt into intersections and let the photographed surface show through.
    for (const casing of [true, false])
      for (let t = byType.length - 1; t >= 0; t--) {
        if (!byType[t].length) continue;
        viewport.city.beginPath();
        for (const pts of byType[t]) path(viewport.city, pts);
        viewport.city.lineWidth = roadWidths[t] + (casing ? (t < 5 ? 1.5 : 0.9) : 0);
        viewport.city.strokeStyle = casing
          ? t < 9
            ? "#d7c6a988"
            : "#cfbd9e63"
          : t < 5
            ? "#73787aaa"
            : t < 9
              ? "#86858182"
              : "#d4c3a977";
        viewport.city.stroke();
      }
    if (z > 1.4) {
      viewport.city.lineCap = "butt";
      viewport.city.lineWidth = 0.18;
      viewport.city.strokeStyle = "#ece0bc8c";
      viewport.city.setLineDash([3.5, 5.5]);
      for (let t = 0; t < 4; t++) {
        viewport.city.beginPath();
        for (const pts of byType[t]) path(viewport.city, pts);
        viewport.city.stroke();
      }
      viewport.city.setLineDash([]);
    }
    screenTransform(viewport.city);
    drawCivicGround();
    for (const c of cells)
      if (c.ready) {
        for (const m of c.models) {
          const rad = Math.max(m.b[2] - m.b[0], m.b[3] - m.b[1]) + m.h;
          if (!areaOnScreen(m.mid, rad)) continue;
          if (heroes.some(([key, p]) => replacedByLandmark(key, p, m.mid, m))) continue;
          if (!replacesBuilding(m)) objects.push(m);
        }
        for (const [x, y, size] of c.trees)
          if (
            areaOnScreen([x, y], 20) &&
            !heroes.some(([key, p]) => p.bakedTrees && replacedByLandmark(key, p, [x, y]))
          )
            objects.push({
              pt: [x, y],
              depth: plane([x, y])[1],
              size,
              seed: Math.abs(x + y),
            });
      }
    viewport.city.fillStyle = "rgba(47,48,43,.25)";
    for (const m of objects)
      if (m.rings) {
        const shadow = pointsAt(m.rings[0]).map(([x, y]) => [
          x + Math.min(32, m.h) * 0.48 * z,
          y + Math.min(32, m.h) * 0.2 * z,
        ]);
        viewport.city.beginPath();
        path(viewport.city, shadow, true);
        viewport.city.fill();
      }
  }
  if (viewport.selected !== "lazaro-cardenas" || z >= 0.5) drawLazaroCardenas();
  if (close && !isCore) drawTrackBeds();
  if (!isCore) drawGrades();
  if (!isCore && z >= 0.3 && !viewport.fastTransit && areaOnScreen(matuteCentre, 115)) {
    objects.push({
      matute: true,
      depth: plane(matuteCentre)[1] + 5,
    });
  }
  if (!isCore)
    objects.push(
      ...physicalObjects.filter(
        (o) =>
          !o.site ||
          !heroes.some(
            ([key, p]) => ["astros", "charros", "velodromo", "hockey"].includes(key) && inRing(...o.p, p.ring),
          ),
      ),
      ...civicTrees(),
    );
  for (const [key, p] of heroes)
    objects.push({
      hero: key,
      depth: plane(p.point)[1] + (key === "basilica" ? 42 : key === "expiatorio" ? 17 : 2),
    });
  // The central deck is continuous. Ground objects below it are occluded by its slab.
  if (!isCore && z >= 0.3 && !viewport.fastTransit && areaOnScreen(matuteCentre, 115)) {
    objects = objects.filter((o) => {
      const p = o.pt || o.mid || o.p;
      if (!p || !Number.isFinite(p[0])) return true;
      const x = p[0] - matuteCentre[0],
        y = p[1] - matuteCentre[1];
      return Math.abs(x * 0.8683 - y * 0.496) > 82.5 || Math.abs(x * 0.496 + y * 0.8683) > 13.6;
    });
  }
  objects.sort((a, b) => a.depth - b.depth);
  for (const o of objects) {
    if (o.matute) {
      matuteTowers();
    } else if (o.type) civicObject(o);
    else if (o.hero) {
      if (o.hero === "martires") shrineShadow(scene.metroPlaces.martires.point);
      placeRaster(universityImage(o.hero), metro.plates[o.hero]);
    } else if (o.pt) metroTree(o);
    else metroBuilding(o);
  }
  if (transitioning) {
    const t = clamp((z - 0.92) / 0.38, 0, 1);
    viewport.city.globalAlpha = 1 - t * t * (3 - 2 * t);
    viewport.city.drawImage(buildingState.transitionCanvas, 0, 0, viewport.width, viewport.height);
  }
  viewport.city.restore();
  screenTransform(viewport.city);
  if (metroCells.size > 90)
    for (const [key, entry] of metroCells)
      if (entry.frame < tileState.metroTick - 3) {
        metroCells.delete(key);
        tileState.roadGeometryRevision++;
      }
}
function renderMetroRoute() {
  const z = viewport.camera.z;
  viewport.city.lineCap = "round";
  viewport.city.lineJoin = "round";
  for (const [color, weight] of [
    ["#f4e2bf", 5.9],
    ["#aa4936", 3.2],
  ])
    for (const r of scene.routes) {
      const [a, b] = scene.tunnel[r.direction];
      viewport.city.beginPath();
      path(viewport.city, pointsAt(r.points.slice(0, a + 1)));
      path(viewport.city, pointsAt(r.points.slice(b)));
      viewport.city.strokeStyle = color;
      viewport.city.lineWidth = Math.max(weight * z, weight * 0.3);
      viewport.city.stroke();
    }
  if (z > 0.32)
    for (const st of scene.stops) {
      const [x, y] = cameraPoint(st.point);
      viewport.city.beginPath();
      viewport.city.arc(x, y, Math.max(2, z * 3.3), 0, Math.PI * 2);
      viewport.city.fillStyle = "#f9eed4";
      viewport.city.fill();
      viewport.city.strokeStyle = "#a8503a";
      viewport.city.lineWidth = Math.max(0.8, z);
      viewport.city.stroke();
    }
}

// In the painted Centro each depth texel gives the foreground silhouette's
// ground contact, in half projected metres below that texel. Compare that
// contact with the car's ground plane independently for each part of the body.

export { regionalBase };
