import { frontageIndex, neighbourhoodFront } from "../places/barrios-centro.js";
import { centroDepth } from "./centro-depth.js";
import { spatialGroups } from "../data/spatial-groups.js";
import { resourceURL } from "../data/resources.js";
import { cityRadius, inRing, inversePlane } from "../core/projection.js";
import { queueRedraw } from "../core/navigation.js";
import { cosine, plane, rise, scene, sine, tilt, viewport } from "../core/viewport.js";
import { bbox, cameraPoint, max, min } from "../render/geometry.js";
import { terrainRegionClip } from "../terrain/surface.js";

const tileState = {
  roadGeometryRevision: undefined,
  metroTick: undefined,
  visibleCars: undefined,
  movingHits: undefined,
};

let illustration;
let overview;
let fullCentre;
function centreImage(full = false) {
  if (full && !fullCentre && illustration.overview) fullCentre = loadPicture(illustration.overview);
  return fullCentre?.naturalWidth ? fullCentre : overview;
}
function regionImage(full = false) {
  if (full && !metropolitanOverview.src) metropolitanOverview = loadPicture(metro.overview);
  return metropolitanOverview.naturalWidth ? metropolitanOverview : arrivalOverview;
}
let metro;
let metroOrigin;
let metU;
let metV;
const regionRadius = cityRadius;
const metPictures = {};
let decodedPictures;
function loadPicture(src, done = queueRedraw, img = new Image()) {
  if (!img.src) img.src = resourceURL(src);
  img
    .decode()
    .then(() => {
      decodedPictures.add(img);
      done();
    })
    .catch(() => {
      if (!img.naturalWidth) done();
    });
  return img;
}
let arrivalOverview;
let metropolitanOverview;
let metroCells;
let localGroups;
let neighbourhoodFronts;
const decodedFronts = new WeakMap();
export function districtFrontFor(model) {
  if (!model.barrio || model.frontsReady) return model.barrio;
  const [x, y] = model.mid;
  const area = localGroups.get(Math.floor(x / 512), Math.floor(y / 512));
  if (!area) return model.barrio;
  model.frontsReady = true;
  if (area.fronts) {
    if (!decodedFronts.has(area.fronts)) decodedFronts.set(area.fronts, frontageIndex(area.fronts));
    model.barrio = neighbourhoodFront(
      decodedFronts.get(area.fronts),
      model.mid,
      model.seed,
      model.h,
      model.use,
    );
  }
  return model.barrio;
}
const roadWidths = [22, 19, 16, 12, 10, 7, 7, 6, 4.4, 4, 2.5, 2, 2, 3];
const facadeMatrices = [];

function visibleBox(margin = 0) {
  const x = viewport.width / (2 * viewport.camera.z) + margin,
    y = viewport.height / (2 * viewport.camera.z) + margin;
  return bbox(
    [
      [viewport.camera.x - x, viewport.camera.y - y],
      [viewport.camera.x + x, viewport.camera.y - y],
      [viewport.camera.x + x, viewport.camera.y + y],
      [viewport.camera.x - x, viewport.camera.y + y],
    ].map(([a, b]) => inversePlane(a, b)),
  );
}
function metroClip(ctx) {
  if (terrainRegionClip(ctx)) return;
  const [x, y] = cameraPoint(metroOrigin);
  ctx.beginPath();
  ctx.ellipse(
    x,
    y,
    regionRadius * viewport.camera.z,
    regionRadius * tilt * viewport.camera.z,
    0,
    0,
    Math.PI * 2,
  );
  ctx.clip();
}
function placeRaster(img, b) {
  if (img?.complete && img.naturalWidth) {
    viewport.city.drawImage(
      img,
      (b[0] - viewport.camera.x) * viewport.camera.z + viewport.width / 2,
      (b[1] - viewport.camera.y) * viewport.camera.z + viewport.height / 2,
      b[2] * viewport.camera.z,
      b[3] * viewport.camera.z,
    );
  }
}
function outlineBounds(rr) {
  let l = Infinity,
    b = Infinity,
    r = -Infinity,
    t = -Infinity;
  for (const [x, y] of rr) {
    l = Math.min(l, x);
    r = Math.max(r, x);
    b = Math.min(b, y);
    t = Math.max(t, y);
  }
  return [l, b, r, t];
}
// The padded geometry cache includes neighbours that could cast a shadow
// or occlude a vehicle. Only fetch photography for visible ground or roofs.
export function requestPhoto(entry) {
  if (!entry?.photoSource || entry.photo) return;
  entry.photo = loadPicture(entry.photoSource, () => {
    if (metroCells.get(entry.i + "_" + entry.j) === entry) queueRedraw();
  });
}
function metroCell(i, j) {
  const key = i + "_" + j;
  const detail = localGroups.get(i, j);
  const source = metro.cells[key] || detail?.terrain;
  if (!source) return null;
  const local = !!detail?.terrain || !!metro.relativeCells?.[key];
  let entry = metroCells.get(key);
  if (entry) {
    entry.frame = tileState.metroTick;
    if (detail?.trees) entry.trees = detail.trees;
    return entry;
  }
  entry = {
    frame: tileState.metroTick,
    roads: [],
    models: [],
    local: new Map(),
    trees: detail?.trees || source[3] || [],
    i,
    j,
    ortho: source[2] > 0.6,
  };
  metroCells.set(key, entry);
  entry.photoSource = source[1];
  if (!source[0]) {
    entry.ready = true;
    return entry;
  }
  fetch(resourceURL(source[0]))
    .then(async (response) => {
      if (!response.ok) throw Error("No se pudo cargar la manzana");
      const file = await response.arrayBuffer(),
        header = new DataView(file),
        streams = [];
      let pos = 12;
      for (let i = 0; i < 3; i++) {
        const count = header.getUint32(4 * i, true);
        streams.push(
          count
            ? new Response(
                new Blob([new Uint8Array(file, pos, count)])
                  .stream()
                  .pipeThrough(new DecompressionStream("deflate")),
              ).arrayBuffer()
            : null,
        );
        pos += count;
      }
      return Promise.all(streams);
    })
    .then(([buffer, materials, lineBuffer]) => {
      const fabric = materials ? new Uint8Array(materials) : null;
      if (metroCells.get(key) !== entry) return;
      const a = new Int16Array(buffer);
      let k = 0;
      while (k < a.length) {
        const type = a[k++],
          num = a[k++],
          rings = [];
        for (let n = 0; n < num; n++) {
          const len = a[k++],
            ring = [];
          for (let v = 0; v < len; v++)
            ring.push([a[k++] / 2 + (local ? i * 512 : 0), a[k++] / 2 + (local ? j * 512 : 0)]);
          rings.push(ring);
        }
        if (type < 0) {
          entry.roads.push([rings[0], -type - 1]);
          continue;
        }
        const outer = rings[0];
        if (outer.length < 3) continue;
        const b = outlineBounds(outer);
        const mid = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
        const openShelter = scene.busShelterCells?.[key]?.some((p) => inRing(...p, outer));
        let h = openShelter ? 3.1 : type,
          heritage = false;
        for (const name of ["basilica", "expiatorio"]) {
          const landmark = scene.metroPlaces[name];
          if (
            Math.abs(mid[0] - landmark.point[0]) > 100 ||
            Math.abs(mid[1] - landmark.point[1]) > 100 ||
            !inRing(...landmark.point, outer)
          )
            continue;
          // The surveyed envelope combines the low convent or annex and the tall church.
          // Its separately illustrated nave occupies a cutout in the lower roof.
          rings.push(landmark.ring);
          h = name === "basilica" ? 8.5 : 9;
          heritage = true;
        }
        const obj = {
          openShelter,
          rings,
          h,
          heritage,
          mid,
          b,
          depth: plane(mid)[1],
          cell: entry,
          seed:
            (Math.imul(Math.round(mid[0] * 4), 160481183) ^ Math.imul(Math.round(mid[1] * 4), 741103597)) >>> 0,
        };
        const idx = entry.models.length * 3;
        const span = Math.max(b[2] - b[0], b[3] - b[1]);
        obj.use = heritage ? 2 : (fabric?.[idx + 2] ?? (h < 14 && span < 46 ? 1 : 0));
        if (obj.use >= 8) {
          obj.wallStyle = obj.use - 8;
          obj.use = [0, 1, 1, 0, 0, 1, 1, 3, 3, 3, 4, 1][obj.wallStyle] ?? 0;
        }
        obj.barrio = neighbourhoodFront(neighbourhoodFronts, mid, obj.seed, h, obj.use);
        obj.front = fabric?.[idx] ?? 255;
        obj.second = fabric?.[idx + 1] ?? 255;
        obj.winding = rings.map(
          (rr) =>
            rr.reduce((sum, a, i) => {
              const b = rr[(i + 1) % rr.length];
              return sum + a[0] * b[1] - b[0] * a[1];
            }, 0) > 0,
        );
        entry.models.push(obj);
        for (let x = Math.floor(b[0] / 48); x <= Math.floor(b[2] / 48); x++)
          for (let y = Math.floor(b[1] / 48); y <= Math.floor(b[3] / 48); y++) {
            const id = x + "," + y;
            let bucket = entry.local.get(id);
            if (!bucket) entry.local.set(id, (bucket = []));
            bucket.push(obj);
          }
      }
      if (lineBuffer) {
        const lines = new Int16Array(lineBuffer);
        for (let n = 0; n < lines.length; n += 5) {
          const m = entry.models[lines[n]];
          if (!m) continue;
          const coordinates = [
            [i * 512 + lines[n + 1] * 0.25, (j + 1) * 512 - lines[n + 2] * 0.25],
            [i * 512 + lines[n + 3] * 0.25, (j + 1) * 512 - lines[n + 4] * 0.25],
          ];
          (m.roofLines ??= []).push(coordinates);
        }
      }
      entry.ready = true;
      tileState.roadGeometryRevision++;
      queueRedraw();
    })
    .catch((e) => {
      console.warn("Geometría de la tesela", key, e.message);
    });
  return entry;
}
function pointsAt(ring, h = 0) {
  return ring.map((q) => cameraPoint(q, h));
}
let centerDepth;

function highEnoughToSee(point, h) {
  if (centerDepth && point[0] > min[0] && point[0] < max[0] && point[1] > min[1] && point[1] < max[1]) {
    const [u, v] = plane(point),
      x = Math.round((u + 1620) * 1.5),
      y = Math.round((v - h * rise + 980) * 1.5);
    if (x >= 0 && x < 5040 && y >= 0 && y < 2940) return centerDepth.at(x, y) * 0.5 < h * rise + 1.15;
  }
  for (const d of [3, 7, 12, 20, 35, 58]) {
    const x = point[0] + sine * d,
      y = point[1] - cosine * d,
      cell = metroCells.get(Math.floor(x / 512) + "_" + Math.floor(y / 512));
    if (!cell?.ready) continue;
    const list = cell.local.get(Math.floor(x / 48) + "," + Math.floor(y / 48));
    if (
      list?.some(
        (m) =>
          m.h > h + (d * tilt) / rise &&
          inRing(x, y, m.rings[0]) &&
          !m.rings.slice(1).some((r) => inRing(x, y, r)),
      )
    )
      return false;
  }
  return true;
}

export function initTileState(art, arrivalImage) {
  illustration = art;
  overview = loadPicture(illustration.preview || illustration.overview);
  fullCentre = illustration.preview ? null : overview;
  metro = illustration.metro;
  localGroups = spatialGroups(metro.groups, queueRedraw);
  metroOrigin = scene.landmarks.cathedral;
  [metU, metV] = plane(metroOrigin);
  decodedPictures = new WeakSet();
  arrivalOverview = loadPicture(metro.arrivalOverview, queueRedraw, arrivalImage);
  metropolitanOverview = new Image();
  for (const [key, src] of Object.entries(metro.art)) {
    Object.defineProperty(metPictures, key, {
      configurable: true,
      get() {
        const picture = loadPicture(src);
        Object.defineProperty(metPictures, key, {
          value: picture,
        });
        return picture;
      },
    });
  }
  metroCells = new Map();
  neighbourhoodFronts = frontageIndex(scene.neighbourhoodFronts ?? []);
  tileState.roadGeometryRevision = 0;
  tileState.metroTick = 0;
  tileState.visibleCars = [];
  tileState.movingHits = [];
  centerDepth = centroDepth(metro.depth, queueRedraw);
}

export {
  centreImage,
  regionImage,
  localGroups,
  arrivalOverview,
  centerDepth,
  decodedPictures,
  facadeMatrices,
  highEnoughToSee,
  illustration,
  inRing,
  inversePlane,
  loadPicture,
  metPictures,
  metU,
  metV,
  metro,
  metroCell,
  metroCells,
  metroClip,
  metroOrigin,
  metropolitanOverview,
  outlineBounds,
  overview,
  placeRaster,
  pointsAt,
  regionRadius,
  roadWidths,
  tileState,
  visibleBox,
};
