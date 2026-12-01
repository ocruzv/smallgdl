import { withinCentre, paintNeighbourhoodFront } from "../../src/places/barrios-centro.js";
import { plazaDeck } from "../../src/places/plaza-tapatia.js";

// Local east/north metres, with the same origin as the atlas. Fade into the neighbouring blocks.
export function historicStrength(x, y) {
  return withinCentre(x, y) ? 1 : 0;
}

function firstBlocks(x, y) {
  const south = x > 170 && x < 500 ? -315 : -245;
  const margin = Math.min(x + 715, 755 - x, y - south, 255 - y);
  const t = Math.max(0, Math.min(1, margin / 85));
  return t * t * (3 - 2 * t);
}

export function prepareFrontages(streets, areas) {
  const buckets = new Map();
  const plazas = areas.filter(([kind]) => kind === "paving");
  for (const [type, points] of [...streets, ...plazas]) {
    if (["steps", "track", "path"].includes(type)) continue;
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i - 1],
        [x1, y1] = points[i];
      const dx = x1 - x,
        dy = y1 - y,
        length = Math.hypot(dx, dy);
      if (length <= 1) continue;
      const edge = { x, y, dx, dy, length };
      for (
        let col = Math.floor((Math.min(x, x1) - 22) / 96);
        col <= Math.floor((Math.max(x, x1) + 22) / 96);
        col++
      )
        for (
          let row = Math.floor((Math.min(y, y1) - 22) / 96);
          row <= Math.floor((Math.max(y, y1) + 22) / 96);
          row++
        ) {
          const key = col + "," + row;
          if (!buckets.has(key)) buckets.set(key, []);
          buckets.get(key).push(edge);
        }
    }
  }
  return buckets;
}

function facesStreet(a, b, center, streets) {
  const ux = b[0] - a[0],
    uy = b[1] - a[1],
    width = Math.hypot(ux, uy);
  const x = (b[0] + a[0]) / 2,
    y = (b[1] + a[1]) / 2;
  // An interior party wall can run parallel to the next street. Only accept streets on its exposed side.
  const direction = Math.sign(ux * (y - center[1]) - uy * (x - center[0]));
  const nearby = streets.get(Math.floor(x / 96) + "," + Math.floor(y / 96)) ?? [];
  return nearby.some((s) => {
    if (Math.abs(ux * s.dx + uy * s.dy) < 0.77 * width * s.length) return false;
    const t = Math.max(0, Math.min(1, ((x - s.x) * s.dx + (y - s.y) * s.dy) / s.length ** 2));
    const dx = s.x + t * s.dx - x,
      dy = s.y + t * s.dy - y;
    return dx * dx + dy * dy < 22 ** 2 && (ux * dy - uy * dx) * direction >= -width;
  });
}

function elevationStyle(x, y, seed) {
  // Documented arcades around the Cruz de Plazas and along the pedestrian axis facing Plaza Tapatía.
  if (
    (x > -556 && x < -379 && y > -120 && y < -98) ||
    (x > -569 && x < -464 && y > -39 && y < -20) ||
    (x > -563 && x < -532 && y > -24 && y < 63)
  )
    return 0;
  if (x > -55 && x < 430 && y > 14 && y < 55) return 0;
  if (x > 180 && y < -55) return seed % 4 === 0 ? 2 : 4;
  return [1, 2, 3, 5, 5][seed % 5];
}

function shell(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

// Each sheet holds six illustrated elevations viewed straight on.
function samplePanel(ctx, atlas, cell, start, span, width, height, x = 0, y = 0, top = 0, fraction = 1) {
  const w = atlas.width / 2,
    h = atlas.height / 3;
  ctx.drawImage(
    atlas,
    ((cell % 2) + start) * w + 2,
    (Math.floor(cell / 2) + top) * h + 2,
    w * span - 4,
    h * fraction - 4,
    x,
    y,
    width,
    height,
  );
}

function joyero(ctx, atlas, width, height, entrance) {
  const wing = Math.min(18, width * 0.36),
    count = Math.max(1, Math.round((width - wing) / 12 / 2));
  if (entrance) {
    const bay = (width - wing) / (2 * count);
    for (let i = 0; i < count; i++) {
      samplePanel(ctx, atlas, 4, 0, 0.34, bay + 0.02, height, bay * i);
      samplePanel(ctx, atlas, 4, 0.67, 0.33, bay + 0.02, height, width - bay * (i + 1));
    }
    samplePanel(ctx, atlas, 4, 0.34, 0.33, wing, height, (width - wing) / 2);
  } else {
    const bays = Math.max(1, Math.round(width / 10));
    for (let i = 0; i < bays; i++)
      samplePanel(ctx, atlas, 4, 0, 0.34, width / bays + 0.02, height, (i * width) / bays);
  }
}

const profileCache = new WeakMap();
export function streetWall(ctx, art, model, ring, i, a, b, metres, pixelsHigh, lit, streets) {
  const atlas = art.fachadas,
    tall = art.altos;
  let edges = profileCache.get(ring);
  if (!edges) {
    edges = [];
    profileCache.set(ring, edges);
  }
  const from = ring[i],
    to = ring[i + 1];
  const x = (from[0] + to[0]) / 2,
    y = (from[1] + to[1]) / 2;
  const front = (edges[i] ??= !model.inner.includes(ring) && facesStreet(from, to, model.center, streets));
  const h = model.h,
    seed = Math.abs(model.seed);
  const [l, r] = a[0] < b[0] ? [a, b] : [b, a];
  ctx.save();
  ctx.globalAlpha = model.strength;
  ctx.transform((r[0] - l[0]) / metres, (r[1] - l[1]) / metres, 0, pixelsHigh / h, ...l);
  if (Math.abs(model.center[0] - 272.5) < 1.5 && Math.abs(model.center[1] + 38.5) < 1.5) {
    joyero(ctx, tall, metres, h, metres > 45 && Math.abs(to[1] - from[1]) < 0.6 * metres);
  } else if (front) {
    const style = elevationStyle(x, y, seed),
      sx = ((style % 2) * atlas.width) / 2,
      sy = (Math.floor(style / 2) * atlas.height) / 3;
    const sw = atlas.width / 2,
      sh = atlas.height / 3;
    const count = Math.max(1, Math.round(metres / (style === 0 ? 19 : 24)));
    const panel = metres / count,
      sourceWidth = Math.min(1, panel / 16) * sw;
    const base = Math.min(h, style === 4 ? 11 : 10),
      upper = h - base;
    const stories = Math.ceil(upper / 3.7);
    const modern = style === 4 || h >= 15;
    for (let k = 0; k < count; k++) {
      if (modern) {
        const cell = style === 4 ? 2 : x > -100 && seed % 3 === 0 ? 3 : 5;
        const extra = Math.max(0, h - 15),
          rows = Math.ceil(extra / 3.6);
        for (let n = 0; n < rows; n++)
          samplePanel(
            ctx,
            tall,
            cell,
            0,
            1,
            panel + 0.01,
            extra / rows + 0.01,
            k * panel,
            (n * extra) / rows,
            0.08,
            0.3,
          );
        samplePanel(
          ctx,
          tall,
          cell,
          0,
          Math.min(1, Math.max(0.22, panel / 18)),
          panel + 0.01,
          h - extra,
          k * panel,
          extra,
        );
        continue;
      }
      const crop = sx + 2 + ((sw - sourceWidth) * ((seed + k * 3) % 7)) / 7;
      for (let story = 0; story < stories; story++)
        ctx.drawImage(
          atlas,
          crop,
          sy + sh * 0.07,
          sourceWidth - 4,
          sh * 0.32,
          k * panel,
          (story * upper) / stories,
          panel + 0.01,
          upper / stories + 0.01,
        );
      ctx.drawImage(atlas, crop, sy + 2, sourceWidth - 4, sh - 4, k * panel, upper, panel + 0.01, base);
    }
    shell(ctx, 0, h - 0.27, metres, 0.27, "#5a534c");
  } else {
    // Party walls retain their stucco, repairs, slab lines and corner returns.
    const courtyard = model.inner.includes(ring);
    const secondary = !courtyard && (metres > 18 || h > 9);
    const cell = courtyard ? 1 : secondary ? 1 + (seed % 3 === 0 ? 2 : 0) : 0;
    const count = Math.max(1, Math.round(metres / (cell === 0 ? 20 : 16)));
    const levels = Math.max(1, Math.round(h / (cell === 0 ? 12 : 9)));
    for (let k = 0; k < count; k++)
      for (let j = 0; j < levels; j++)
        samplePanel(
          ctx,
          tall,
          cell,
          0,
          Math.min(1, Math.max(0.25, metres / count / 14)),
          metres / count + 0.02,
          h / levels + 0.02,
          (k * metres) / count,
          (j * h) / levels,
        );
  }
  if (front && model.barrio && firstBlocks(x, y) < 0.35 && (model.barrio.shop !== null || h < 24)) {
    paintNeighbourhoodFront(ctx, art.barrios, model.barrio, metres, h, seed);
  }
  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, lit ? "#ffdfae10" : "#303c4c31");
  shade.addColorStop(0.72, lit ? "#ffdfae04" : "#303c4c47");
  shade.addColorStop(1, lit ? "#473d3838" : "#26344362");
  shell(ctx, 0, 0, metres, h, shade);
  shell(ctx, 0, 0, metres, 0.3, lit ? "#f4dfb8" : "#cfbd9e");
  if (front && model.center[0] > -360 && x < 500 && seed % 3 === 0 && metres > 7 && h > 5) {
    const n = Math.max(1, Math.round(metres / 8)),
      bay = metres / n,
      top = h - 3.1;
    const fabric = ["#926e50", "#717f71", "#a55e43", "#a99b72"][seed % 4];
    for (let j = 0; j < n; j++) {
      if ((seed + j) % 3 === 1) continue;
      const u = j * bay + 0.45,
        v = (j + 1) * bay - 0.55;
      ctx.fillStyle = "#37414550";
      ctx.fillRect(u + 0.18, top + 0.7, v - u, 0.9);
      ctx.fillStyle = fabric;
      ctx.beginPath();
      ctx.moveTo(u, top);
      ctx.lineTo(v, top);
      ctx.lineTo(v + 0.3, top + 0.9);
      ctx.lineTo(u - 0.3, top + 0.9);
      ctx.closePath();
      ctx.fill();
      shell(ctx, u - 0.3, top + 0.87, v - u + 0.6, 0.17, "#e4c391");
    }
  }
  ctx.restore();
}

function trace(ctx, points) {
  ctx.moveTo(...points[0]);
  for (const p of points.slice(1)) ctx.lineTo(...p);
  ctx.closePath();
}

export function addRoofRelief(ctx, model, project, z) {
  ctx.save();
  ctx.globalAlpha = model.strength;
  const rings = [...model.outer, ...model.inner].map((r) => r.map((p) => project(p, model.h)));
  ctx.beginPath();
  for (const ring of rings) trace(ctx, ring);
  ctx.clip("evenodd");
  // Project parapets inward. The photo in each roof and every mapped patio stay registered with the parcel.
  ctx.lineJoin = "round";
  for (const [dx, dy, w, color] of [
    [1.05, 0.58, 1.0, "#50464266"],
    [0.55, 0.31, 0.52, "#72644f99"],
    [0, 0, 0.74, "#f1dfc4"],
  ]) {
    ctx.save();
    ctx.translate(dx * z, dy * z);
    ctx.strokeStyle = color;
    ctx.lineWidth = w * z;
    ctx.beginPath();
    for (const ring of rings) trace(ctx, ring);
    ctx.stroke();
    ctx.restore();
  }
  const [x, y] = model.center,
    h = model.h;
  // Interior clearance at the work point excludes atria as well as narrow roofs.
  const [u, v] = project([x, y], h);
  const free = (a, b) => ctx.isPointInPath(u + a * z, v + b * z, "evenodd");
  ctx.beginPath();
  for (const ring of rings) trace(ctx, ring);
  if (
    model.h > 4 &&
    model.h < 24 &&
    model.seed % 4 === 0 &&
    [
      [0, 0],
      [2, 1],
      [-2, -1],
      [2, -1],
      [-2, 1],
    ].every((q) => free(...q))
  ) {
    ctx.fillStyle = "#463e386b";
    ctx.beginPath();
    ctx.ellipse(u + 1.3 * z, v + 0.42 * z, 1.55 * z, 0.65 * z, 0.15, 0, 2 * Math.PI);
    ctx.fill();
    if (model.seed % 3 === 0) {
      const corners = [
        [-1.5, -1],
        [-1.5, 1],
        [1.5, 1],
        [1.5, -1],
      ];
      const points = (dz) => corners.map(([dx, dy]) => project([x + dx, y + dy], h + dz));
      const low = points(0),
        high = points(1.65);
      for (let j = 0; j < 4; j++) {
        const k = (j + 1) % 4;
        ctx.beginPath();
        trace(ctx, [low[j], low[k], high[k], high[j]]);
        ctx.fillStyle = j % 2 ? "#98775b" : "#b29a7a";
        ctx.fill();
      }
      ctx.beginPath();
      trace(ctx, high);
      ctx.fillStyle = "#d7c2a1";
      ctx.fill();
    } else {
      ctx.fillStyle = "#504b44";
      ctx.fillRect(u - 0.72 * z, v - 1.18 * z, 1.44 * z, 1.13 * z);
      ctx.beginPath();
      ctx.ellipse(u, v - 0.08 * z, 0.72 * z, 0.32 * z, 0, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = "#888579";
      ctx.beginPath();
      ctx.ellipse(u, v - 1.2 * z, 0.72 * z, 0.31 * z, 0, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = "#504f49";
      ctx.fillRect(u - 0.29 * z, v - 1.5 * z, 0.58 * z, 0.22 * z);
    }
  }
  ctx.restore();
}

export function pavePlazas(ctx, scene, groundTransform) {
  ctx.save();
  groundTransform(ctx);
  for (const [kind, ring] of [["paving", plazaDeck], ...scene.areas]) {
    if (kind !== "paving") continue;
    const xs = ring.map((p) => p[0]),
      ys = ring.map((p) => p[1]);
    const left = Math.min(...xs),
      right = Math.max(...xs),
      south = Math.min(...ys),
      north = Math.max(...ys);
    const x = (left + right) / 2,
      y = (north + south) / 2;
    if (x < -380 || x > 480 || y < -105 || y > 75 || right - left < 8) continue;
    ctx.save();
    ctx.beginPath();
    trace(ctx, ring);
    ctx.clip();
    const west = x < -200,
      palette = west ? ["#c2b8a9", "#d4cabb", "#bdb3a5"] : ["#c9b498", "#dac7a9", "#bca78e"];
    shell(ctx, left, south, right - left, north - south, palette[0]);
    // Broad bands from the paving, thin individual joints only visible at street zoom.
    ctx.lineWidth = 0.12;
    ctx.strokeStyle = palette[2];
    ctx.beginPath();
    for (let v = Math.floor(south / 2) * 2; v <= north; v += 2) {
      ctx.moveTo(left, v);
      ctx.lineTo(right, v);
      for (let u = Math.floor(left / 3) * 3 + (v % 4 === 0 ? 0 : 1.5); u < right; u += 3) {
        ctx.moveTo(u, v);
        ctx.lineTo(u, v + 2);
      }
    }
    ctx.stroke();
    for (let u = Math.ceil(left / 14) * 14; u < right; u += 14)
      shell(ctx, u, south, 0.62, north - south, palette[1]);
    ctx.beginPath();
    trace(ctx, ring);
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = palette[2];
    ctx.stroke();
    ctx.restore();
  }
  // Surveyed outlines: the paired copas, Fuente de las Ranas and the long pool on Paseo Hospicio.
  for (const { ring, osm } of scene.basins) {
    ctx.save();
    ctx.beginPath();
    trace(ctx, ring);
    ctx.strokeStyle = "#8f8069";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = "#e7d5b8";
    ctx.lineWidth = 0.76;
    ctx.stroke();
    ctx.clip();
    const xs = ring.map((v) => v[0]),
      ys = ring.map((v) => v[1]);
    const lo = Math.min(...xs),
      hi = Math.max(...xs),
      south = Math.min(...ys),
      north = Math.max(...ys);
    const water = ctx.createLinearGradient(lo, south, lo + 0.8, north);
    water.addColorStop(0, "#70958e");
    water.addColorStop(0.78, "#8bb1a7");
    water.addColorStop(1, "#5b7d79");
    shell(ctx, lo, south, hi - lo, north - south, water);
    if (osm === "89819887" || osm === "105867464") {
      ctx.strokeStyle = "#d3ded288";
      ctx.lineWidth = 0.25;
      const cy = (south + north) / 2;
      for (let x = lo + 4; x < hi - 2; x += 5.4) {
        ctx.beginPath();
        ctx.ellipse(x, cy, 1.15, 0.76, 0, 0, 2 * Math.PI);
        ctx.stroke();
        shell(ctx, x - 0.2, cy - 0.2, 0.4, 0.4, "#dde3d4");
      }
    }
    ctx.restore();
  }
  ctx.restore();
}

// The aligned two-way streets run over the Calzada. Their deck fits behind the buildings on the near sidewalk.
export function paintHidalgoDeck(ctx, ways, project) {
  for (const way of ways) {
    for (let i = 1; i < way.p.length; i++) {
      const a = way.p[i - 1],
        b = way.p[i],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        length = Math.hypot(dx, dy);
      if (!length) continue;
      const strip = (offset, width, z, color) => {
        const at = (p, d) => project([p[0] - (dy * d) / length, p[1] + (dx * d) / length], z);
        const lo = offset - width / 2,
          hi = offset + width / 2;
        ctx.beginPath();
        trace(ctx, [at(a, lo), at(b, lo), at(b, hi), at(a, hi)]);
        ctx.fillStyle = color;
        ctx.fill();
      };
      strip(1.3, way.w + 2, 0, "#4c463c4d");
      strip(0, way.w + 1.3, 4.1, "#958974");
      strip(0, way.w, 5.2, "#848685");
      for (const side of [-1, 1]) strip((side * way.w) / 2, 0.6, 5.6, "#d5c8af");
    }
  }
}

export function paintPlatform(ctx, model, project, z) {
  const ring = model.outer[0];
  const roof = ring.map((p) => project(p, model.h));
  for (const p of ring.slice(0, -1)) {
    const floor = project(p),
      top = project(p, model.h);
    ctx.beginPath();
    ctx.moveTo(...floor);
    ctx.lineTo(...top);
    ctx.strokeStyle = "#4d6263";
    ctx.lineWidth = 0.32 * z;
    ctx.stroke();
  }
  ctx.beginPath();
  trace(ctx, roof);
  ctx.fillStyle = "#a8bdba";
  ctx.fill();
  ctx.strokeStyle = "#e2dbbb";
  ctx.lineWidth = 0.42 * z;
  ctx.stroke();
}
