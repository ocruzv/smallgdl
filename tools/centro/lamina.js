import { frontageIndex, neighbourhoodFront } from "../../src/places/barrios-centro.js";
import { cosine, sine, tilt, rise, plane } from "../../src/core/projection.js";
import {
  historicStrength,
  prepareFrontages,
  paintPlatform,
  paintHidalgoDeck,
  streetWall,
  addRoofRelief,
  pavePlazas,
} from "./primer-cuadro.js";

const cityCanvas = document.querySelector("canvas");
const city = cityCanvas.getContext("2d");
const scene = globalThis.paintInputs.geometry;
const artFiles = { images: globalThis.paintInputs.images, places: scene.plates, life: scene.life };
const places = {
  cathedral: { base: 19, relief: 1.6 },
  theatre: { base: 17, relief: 1.68 },
  government: { base: 17, relief: 1.61 },
  cityHall: { base: 16, relief: 1.51 },
  cabanas: { base: 10, relief: 1.49 },
  market: { base: 14, relief: 1.18 },
};
const length = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const dpr = 1;
let camera,
  width,
  height,
  revised = false;
const cameraPoint = ([x, y], z = 0) => {
  const [u, v] = plane([x, y], z);
  return [(u - camera.x) * camera.z + width / 2, (v - camera.y) * camera.z + height / 2];
};

function path(ctx, points, closed = false) {
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  if (closed) ctx.closePath();
}

function polygon(ctx, points, fill, stroke, lineWidth = 0.65) {
  ctx.beginPath();
  path(ctx, points, true);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function segment(ctx, a, b, color, lineWidth) {
  ctx.beginPath();
  ctx.moveTo(...a);
  ctx.lineTo(...b);
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function groundTransform(ctx) {
  const k = dpr * camera.z;
  ctx.setTransform(
    k * cosine,
    k * sine * tilt,
    k * sine,
    -k * cosine * tilt,
    (dpr * width) / 2 - k * camera.x,
    (dpr * height) / 2 - k * camera.y,
  );
}

function screenTransform(ctx) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

const bbox = (points) => [
  Math.min(...points.map((p) => p[0])),
  Math.min(...points.map((p) => p[1])),
  Math.max(...points.map((p) => p[0])),
  Math.max(...points.map((p) => p[1])),
];
const models = scene.buildings.map(([outer, inner, h, seed, kind, station]) => {
  const axisBounds = bbox(
    (kind === "cathedral"
      ? outer.flat().concat(scene.cathedralParts.flatMap((part) => part.outline))
      : outer.flat()
    ).map((p) => plane(p)),
  );
  const [x0, y0, x1, y1] = axisBounds;
  return { station, outer, inner, h: places[kind]?.base ?? h, seed, kind, axisBounds, depth: (y0 + y1) / 2 };
});

const [min, max] = scene.bounds;
const land = [
  [min[0], min[1]],
  [max[0], min[1]],
  [max[0], max[1]],
  [min[0], max[1]],
];

function clipToLand(ctx) {
  ctx.beginPath();
  path(
    ctx,
    land.map((p) => cameraPoint(p)),
    true,
  );
  ctx.clip();
}

const art = {};
const streetLife = artFiles.life;
const plazaObjects = streetLife.props;
const artReady = Promise.all(
  Object.entries(artFiles.images).map(async ([name, src]) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    art[name] = image;
  }),
).then(() => {
  roofPattern = city.createPattern(art.ortho, "no-repeat");
  if (art.orthoCore) corePattern = city.createPattern(art.orthoCore, "no-repeat");
  for (let i = 0; i < 4; i++) facadePatterns.push(city.createPattern(art["facade" + i], "repeat"));
});
let roofPattern, corePattern;
const lonScale = 111320 * Math.cos((20.6768 * Math.PI) / 180);
const coreBounds = [
  [-103.3489, 20.6742],
  [-103.3356, 20.6794],
].map(([lon, lat]) => [(lon + 103.3429) * lonScale, (lat - 20.6768) * 110700]);
const facadePatterns = [];
const areaColors = { green: "#98aa798c", water: "#7aaca9cf", paving: "#d9c8a9c4" };
const streetWidths = {
  motorway: 23,
  trunk: 20,
  primary: 17,
  secondary: 13,
  tertiary: 10,
  unclassified: 8.2,
  residential: 8.2,
  service: 4.8,
  living_street: 6,
  pedestrian: 5.6,
  footway: 2.9,
  path: 2.2,
  track: 3,
  primary_link: 8,
  secondary_link: 7,
};
const walkable = new Set(["pedestrian", "footway", "path"]);
const arterial = new Set(["primary", "trunk", "secondary"]);
function worldImageMatrix(elevation, core = false) {
  const [lo, hi] = core ? coreBounds : [min, max];
  const img = core ? art.orthoCore : art.ortho;
  const [originX, originY] = cameraPoint([lo[0], hi[1]], elevation);
  const sx = ((hi[0] - lo[0]) / img.width) * camera.z;
  const sy = ((hi[1] - lo[1]) / img.height) * camera.z;
  return new DOMMatrix([sx * cosine, sx * sine * tilt, -sy * sine, sy * cosine * tilt, originX, originY]);
}
function plazaPaving() {
  const tex = document.createElement("canvas");
  tex.width = 192;
  tex.height = 192;
  const b = tex.getContext("2d");
  b.fillStyle = "#b3ab9a";
  b.fillRect(0, 0, 192, 192);
  const palette = ["#c6c1af", "#cfc7b4", "#cac3b0", "#d3ccbc", "#c3bdad", "#cbc6b8", "#c9c4b4"];
  for (let j = 0; j < 8; j++)
    for (let i = -1; i < 5; i++) {
      const x = i * 48 + (j % 2) * 24;
      b.fillStyle = palette[((i + 5) * 13 + j * 17 + j * j) % 7];
      b.fillRect(x + 0.8, j * 24 + 0.8, 47.2, 23.2);
    }
  const pattern = city.createPattern(tex, "repeat");
  pattern.setTransform(new DOMMatrix([0.034, 0, 0, 0.034, 0, 0]));
  return pattern;
}
let pavingTexture;
function paintLand() {
  const rim = land.map((p) => cameraPoint(p));
  polygon(
    city,
    rim.map(([x, y]) => [x + 2 * camera.z, y + 9 * camera.z]),
    "#bbad91",
  );
  polygon(city, rim, "#ded2b7");
  city.save();
  clipToLand(city);
  roofPattern.setTransform(worldImageMatrix(0));
  polygon(city, rim, roofPattern);
  if (corePattern) {
    const [[l, b], [r, t]] = coreBounds;
    const patch = [
      [l, b],
      [r, b],
      [r, t],
      [l, t],
    ].map((p) => cameraPoint(p));
    corePattern.setTransform(worldImageMatrix(0, true));
    polygon(city, patch, corePattern);
  }
  groundTransform(city);
  for (const [kind, points] of scene.areas) {
    polygon(
      city,
      points,
      areaColors[kind] || areaColors.paving,
      kind === "paving" ? "#c7b79a88" : "#98a17c55",
      0.65,
    );
  }
  city.lineCap = "round";
  city.lineJoin = "round";
  for (const edge of [true, false]) {
    for (const [type, points] of scene.streets) {
      city.beginPath();
      path(city, points);
      const foot = walkable.has(type),
        main = arterial.has(type);
      city.lineWidth = (streetWidths[type] || 5) + (edge ? 2.7 : 0);
      city.strokeStyle = edge
        ? foot
          ? "#b9a98a80"
          : "#e6dcc47d"
        : foot
          ? "#e9d9bda8"
          : main
            ? "#797e7e82"
            : "#93928b7a";
      city.stroke();
    }
  }
  pavingTexture ||= plazaPaving();
  city.globalAlpha = 0.86;
  polygon(city, streetLife.paving, pavingTexture, "#a99f8f", 0.5);
  city.restore();
  if (revised) pavePlazas(city, scene, groundTransform);
}
function paintShadow(model) {
  const h = model.kind ? places[model.kind].base * places[model.kind].relief : model.h;
  const strength = revised ? model.strength : 0;
  const spread = Math.min(29, h * (0.64 + 0.2 * strength));
  const rings =
    model.kind === "cathedral"
      ? model.outer.concat(scene.cathedralParts.map((part) => part.outline))
      : model.outer;
  for (const ring of rings) {
    const cast = ring.map((p) => {
      const [x, y] = cameraPoint(p);
      return [x + spread * camera.z, y + spread * 0.4 * camera.z];
    });
    if (strength) {
      city.fillStyle = "rgba(36,43,47," + 0.14 * strength + ")";
      city.beginPath();
      path(city, cast, true);
      city.fill();
    }
    polygon(city, cast, model.kind ? "rgba(58,57,49,.28)" : "rgba(49,56,54,.24)");
  }
}
function textureWall(a, b, elevation, edgeMeters, seed, index, light) {
  const l = Math.min(a[0], b[0]) === a[0] ? a : b,
    r = l === a ? b : a;
  const dx = r[0] - l[0],
    dy = r[1] - l[1],
    z = camera.z,
    h = elevation * rise * z;
  const pattern = facadePatterns[index];
  const img = art["facade" + index];
  const metreWidth = index === 3 ? 23 : index === 2 ? 28 : 24;
  const tileCount = Math.max(1, Math.round(edgeMeters / metreWidth));
  const tileWidth = edgeMeters < metreWidth ? metreWidth : edgeMeters / tileCount;
  const verticalRepeats = index === 2 ? Math.max(1, Math.round(elevation / 13.5)) : 1;
  const start = Math.floor(((seed % 6) * img.width) / 6);
  city.save();
  city.transform(dx / edgeMeters, dy / edgeMeters, 0, h / elevation, l[0], l[1]);
  pattern.setTransform(
    new DOMMatrix([
      tileWidth / img.width,
      0,
      0,
      elevation / (img.height * verticalRepeats),
      (-start * tileWidth) / img.width,
      0,
    ]),
  );
  city.fillStyle = pattern;
  city.fillRect(0, 0, edgeMeters, elevation);
  city.fillStyle = light ? "rgba(250,215,166,.11)" : "rgba(46,61,68,.29)";
  city.fillRect(0, 0, edgeMeters, elevation);
  city.restore();
}
function paintBuilding(model) {
  const { outer, inner, h, seed } = model;
  const strength = revised ? model.strength : 0;
  const material = h < 5.4 ? 3 : h > 11.7 ? 2 : seed % 9 === 0 ? 2 : seed % 2;
  for (const ring of [...outer, ...inner]) {
    const high = ring.map((p) => cameraPoint(p, h));
    const positive =
      ring.reduce((a, p, i) => {
        const q = ring[(i + 1) % ring.length];
        return a + p[0] * q[1] - q[0] * p[1];
      }, 0) > 0;
    const forward = positive !== inner.includes(ring);
    for (let i = 0; i < ring.length - 1; i++) {
      const a = high[i],
        b = high[i + 1],
        dx = b[0] - a[0];
      if (dx > 0 !== forward || Math.abs(dx) < 0.08) continue;
      const bottom = h * rise * camera.z,
        lit = (b[1] - a[1]) / dx > 0;
      const wall = [a, b, [b[0], b[1] + bottom], [a[0], a[1] + bottom]];
      const wallShade = city.createLinearGradient(0, a[1] - 0.15 * bottom, 0, a[1] + bottom * 1.16);
      wallShade.addColorStop(0, lit ? "#e0d0b7" : "#b9b1a5");
      wallShade.addColorStop(0.69, lit ? "#cfc2af" : "#b2a899");
      wallShade.addColorStop(1, lit ? "#b3a48c" : "#938b7e");
      polygon(city, wall, wallShade);
      const meters = length(ring[i], ring[i + 1]);
      if (meters > 4.2 && Math.abs(dx) > 0.55 * camera.z && (seed + i) % 9 !== 4)
        textureWall(a, b, h, meters, seed + i, material, lit);
      if (strength && meters > 2.2 && Math.abs(dx) > 0.5 * camera.z)
        streetWall(city, art, model, ring, i, a, b, meters, bottom, lit, streets);
      segment(city, a, b, lit ? "#f0d6ad" : "#a59986", 0.6 * camera.z);
    }
  }
  city.beginPath();
  for (const ring of [...outer, ...inner])
    path(
      city,
      ring.map((p) => cameraPoint(p, h)),
      true,
    );
  const [[l, b], [r, t]] = coreBounds;
  const core =
    Boolean(corePattern) && outer.every((ring) => ring.every(([x, y]) => x >= l && x <= r && y >= b && y <= t));
  const materialImage = core ? corePattern : roofPattern;
  materialImage.setTransform(worldImageMatrix(h, core));
  city.save();
  if (strength)
    city.filter =
      "contrast(" +
      (1 + 0.23 * strength) +
      ") saturate(" +
      (1 + 0.32 * strength) +
      ") brightness(" +
      (1 + 0.035 * strength) +
      ")";
  city.fillStyle = materialImage;
  city.fill("evenodd");
  city.restore();
  city.strokeStyle = "rgba(83,76,65,.53)";
  city.lineWidth = 0.58 * camera.z;
  city.stroke();
  for (const ring of outer) {
    const pts = ring.map((p) => cameraPoint(p, h + 0.22));
    for (let i = 0; i < pts.length - 1; i++) {
      if (pts[i + 1][1] > pts[i][1])
        segment(city, pts[i], pts[i + 1], "rgba(249,232,203,.68)", 0.52 * camera.z);
    }
  }
  if (strength) addRoofRelief(city, model, cameraPoint, camera.z);
}
function paintTree({ point, seed, radius }) {
  const [x, y] = cameraPoint(point),
    z = camera.z;
  const strength = revised ? historicStrength(...point) : 0;
  if (x < -30 * z || x > width + 30 * z || y < -10 * z || y > height + 30 * z) return;
  const type = radius
    ? seed % 17 === 4
      ? "jacaranda"
      : "laurel"
    : seed % 13 === 4
      ? "jacaranda"
      : seed % 17 === 8
        ? "palm"
        : seed % 3 === 1
          ? "citrus"
          : "laurel";
  const sprite = art[type],
    w = (radius ? radius * 2.04 : type === "palm" ? 6.4 : 8.3 + (seed % 6) * 0.85) * z;
  const h = ((w * sprite.height) / sprite.width) * (type === "palm" ? 1.23 : 1.09);
  city.fillStyle = "rgba(52,65,52,.25)";
  city.beginPath();
  city.ellipse(x + w * 0.25, y + w * 0.065, w * 0.49, w * 0.18, 0.18, 0, 2 * Math.PI);
  city.fill();
  if (strength) {
    city.beginPath();
    city.ellipse(x + w * 0.38, y + w * 0.105, w * 0.58, w * 0.22, 0.18, 0, 2 * Math.PI);
    city.fillStyle = "rgba(34,51,50," + 0.3 * strength + ")";
    city.fill();
  }
  city.save();
  if (strength)
    city.filter =
      "saturate(" + (1 + strength * (0.13 + (seed % 5) * 0.035)) + ") contrast(" + (1 + strength * 0.1) + ")";
  city.drawImage(sprite, x - w / 2, y - h, w, h);
  city.restore();
}
function paintPlace(obj) {
  const bounds = artFiles.places[obj.kind];
  const z = camera.z;
  const x = (bounds.left - camera.x) * z + width / 2;
  const y = (bounds.top - camera.y) * z + height / 2;
  city.drawImage(art[obj.kind], x, y, bounds.width * z, bounds.height * z);
}
function paintPlaza(obj) {
  const [x, y] = cameraPoint(obj.point);
  const img = art[obj.type];
  const size = { rotunda: 1.17, kiosk: 1.57, copa: 1.4, quetzal: 1.34 }[obj.type];
  const w = obj.width * size * camera.z,
    h = (w * img.height) / img.width;
  city.drawImage(img, x - w / 2, y - h + w * 0.2, w, h);
}
const shirts = ["#b85e45", "#3d666a", "#b5a152", "#f1e2c5", "#597b85", "#6d464d", "#e4b96e"];
function paintPedestrian({ point, seed }) {
  const [x, y] = cameraPoint(point),
    z = camera.z;
  if (x < -8 || x > width + 8 || y < -8 || y > height + 8) return;
  city.save();
  city.translate(x, y);
  city.scale(z, z);
  city.fillStyle = "#655b474f";
  city.beginPath();
  city.ellipse(0.65, 0.03, 0.9, 0.24, -0.1, 0, Math.PI * 2);
  city.fill();
  segment(city, [-0.1, -0.69], [-0.2, 0.03], "#434847", 0.22);
  segment(city, [0.12, -0.69], [0.25, 0.01], "#434847", 0.2);
  city.fillStyle = shirts[seed % shirts.length];
  city.beginPath();
  city.ellipse(0, -0.94, 0.31, 0.52, -0.07, 0, Math.PI * 2);
  city.fill();
  city.fillStyle = seed % 4 ? "#8b654f" : "#c9a77d";
  city.beginPath();
  city.arc(0, -1.59, 0.22, 0, Math.PI * 2);
  city.fill();
  city.restore();
}
function paintBench({ point }) {
  const [x, y] = point;
  segment(city, cameraPoint([x - 1, y], 0.5), cameraPoint([x + 1, y], 0.5), "#694e3b", 0.62 * camera.z);
  segment(
    city,
    cameraPoint([x - 1, y + 0.27], 0.85),
    cameraPoint([x + 1, y + 0.27], 0.85),
    "#917456",
    0.32 * camera.z,
  );
}
const objectList = [
  ...models,
  ...scene.trees.map((point, i) => ({
    point,
    radius: point[2],
    seed: (i * 29 + 13) % 97,
    depth: plane(point)[1] + 1,
    type: "tree",
  })),
  ...streetLife.people.map((point, seed) => ({ point, seed, type: "pedestrian", depth: plane(point)[1] })),
  ...streetLife.benches.map((point) => ({ point, type: "bench", depth: plane(point)[1] })),
  ...Object.entries(plazaObjects).map(([type, data]) => ({
    ...data,
    type: data.type || type,
    depth: plane(data.point)[1],
  })),
].sort((a, b) => a.depth - b.depth);
const kioskCenter = plazaObjects.kiosk.point;
const fronts = frontageIndex(globalThis.paintInputs.fronts);
for (const m of models) {
  const [left, bottom, right, top] = bbox(m.outer.flat());
  m.center = [(left + right) / 2, (top + bottom) / 2];
  m.strength = historicStrength(...m.center);
  m.barrio = neighbourhoodFront(fronts, m.center, Math.abs(m.seed), m.h, 0);
}
const streets = prepareFrontages(scene.streets, scene.areas);
// The transit relation combines two surface platforms with a third polygon beneath Plaza Tapatía.
const platforms = models
  .filter((m) => m.station)
  .flatMap((m) =>
    m.outer.slice(0, 2).map((ring) => {
      const axisBounds = bbox(ring.map((p) => plane(p))),
        depth = (axisBounds[1] + axisBounds[3]) / 2;
      return { ...m, station: undefined, platform: true, h: 3.6, outer: [ring], axisBounds, depth };
    }),
  );
const surfaceModels = models.filter((m) => !m.station).concat(platforms);
const surfaceObjects = objectList
  .filter((m) => !m.station)
  .concat(platforms)
  .sort((a, b) => a.depth - b.depth);
function paintMaster() {
  screenTransform(city);
  city.fillStyle = "#e8e0ce";
  city.fillRect(0, 0, width, height);
  paintLand();
  city.save();
  clipToLand(city);
  const visible = (obj) => {
    let [l, t, r, b] = obj.axisBounds;
    if (obj.kind) {
      const bounds = artFiles.places[obj.kind];
      l = Math.min(l, bounds.left);
      t = Math.min(t, bounds.top);
      r = Math.max(r, bounds.left + bounds.width);
      b = Math.max(b, bounds.top + bounds.height);
    } else t -= obj.h * rise;
    return (
      (r - camera.x) * camera.z + width / 2 > -50 &&
      (l - camera.x) * camera.z + width / 2 < width + 50 &&
      (b - camera.y) * camera.z + height / 2 > -30 &&
      (t - camera.y) * camera.z + height / 2 < height + 40
    );
  };
  if (revised) paintHidalgoDeck(city, scene.bridges, cameraPoint);
  for (const obj of revised ? surfaceModels : models) if (visible(obj)) paintShadow(obj);
  // Transit is painted as a geographic layer after the illustrated plates are assembled.
  for (const obj of revised ? surfaceObjects : objectList) {
    if (obj.type === "tree") paintTree(obj);
    else if (obj.type === "pedestrian") paintPedestrian(obj);
    else if (obj.type === "bench") paintBench(obj);
    else if (obj.type) paintPlaza(obj);
    else if (visible(obj)) {
      if (obj.platform) paintPlatform(city, obj, cameraPoint, camera.z);
      else if (obj.kind) paintPlace(obj);
      else if (length(obj.outer[0][0], kioskCenter) > 8) paintBuilding(obj);
    }
  }
  city.restore();
}

globalThis.paintTile = async function ({ x, y, size, scale, bleed }, improved) {
  await artReady;
  width = height = cityCanvas.width = cityCanvas.height = (size + 2 * bleed) * scale;
  camera = { x: x + size / 2, y: y + size / 2, z: scale };
  revised = improved;
  paintMaster();
  return cityCanvas.toDataURL("image/webp", 0.89).split(",")[1];
};
