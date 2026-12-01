import { resourceURL } from "../data/resources.js";
import { queueRedraw } from "../core/navigation.js";
import { clamp, cosine, lerp, rise, scene, sine, tilt, viewport } from "../core/viewport.js";
import { cameraPoint, screenTransform } from "../render/geometry.js";
import { transitState } from "../mobility/transit.js";
import { metroOrigin, regionRadius } from "../tiles/metropolis.js";

const terrainState = {
  terrainStage: undefined,
  paintingFlatGround: undefined,
};

const groundGrids = [];
let terrainSources;
function requestTerrainForView() {
  if (!viewport.width || !viewport.height) return;
  const { x, y, z } = viewport.camera,
    nx = z < 0.35 ? 19 : 7,
    ny = z < 0.35 ? 13 : 5;
  const visible = new Set();
  let rugged = false;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const u = x + ((i / (nx - 1) - 0.5) * viewport.width) / z,
        v = y + ((j / (ny - 1) - 0.5) * viewport.height) / z;
      for (const grid of terrainSources) {
        const gx = (cosine * u + (sine * v) / tilt - grid.origin[0]) / grid.step;
        const gy = (grid.origin[1] - sine * u + (cosine * v) / tilt) / grid.step;
        if (gx < 0 || gy < 0 || gx >= grid.w - 1 || gy >= grid.h - 1) continue;
        const level = grid.patches
          ? z < 0.64
            ? grid.coarse
            : grid.patches[Math.floor(gx / 256) + "_" + Math.floor(gy / 256)]
          : grid;
        visible.add(level);
        if (
          !grid.rough ||
          sampleGrid(
            grid.rough,
            grid.mw,
            grid.mh,
            (gx * (grid.mw - 1)) / (grid.w - 1),
            (gy * (grid.mh - 1)) / (grid.h - 1),
          ) >=
            0.12 * 255
        )
          rugged = true;
        break;
      }
    }
  if (!rugged) return;
  for (const grid of visible) {
    if (grid.started || performance.now() < grid.retryAt) continue;
    grid.started = true;
    loadTerrainGrid(grid).catch((error) => {
      grid.started = false;
      grid.retryAt = performance.now() + 4000;
      console.warn("Relieve", error.message);
      setTimeout(() => {
        lastTerrainFrame = null;
        queueRedraw();
      }, 4100);
    });
  }
}
let terrainView = null;
let lastTerrainFrame = null;
async function loadTerrainGrid({ samples, w, h, mw, mh, origin, step }) {
  const response = await fetch(resourceURL(samples));
  if (!response.ok) throw Error("No se pudo cargar la elevación");
  const buffer = await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const count = w * h;
  if (buffer.byteLength !== 3 * count + mw * mh) throw Error("Cuadrícula de elevación incompleta");
  const deltas = new DataView(buffer, 0, 2 * count),
    heights = new Int16Array(count);
  for (let row = 0; row < count; row += w) {
    let metres = 0;
    for (let i = row; i < row + w; i++) {
      metres += deltas.getInt16(2 * i, true);
      heights[i] = metres;
    }
  }
  const light = new Uint8Array(buffer, 2 * count, count),
    rough = new Uint8Array(buffer, 3 * count, mw * mh);
  groundGrids.push({
    w,
    h,
    mw,
    mh,
    origin,
    step,
    heights,
    light,
    rough,
  });
  groundGrids.sort((a, b) => a.step - b.step);
  queueRedraw();
}
function sampleGrid(values, w, h, x, y) {
  x = clamp(x, 0, w - 1.00001);
  y = clamp(y, 0, h - 1.00001);
  const i = Math.floor(x),
    j = Math.floor(y),
    k = i + j * w,
    fx = x - i,
    fy = y - j;
  return lerp(lerp(values[k], values[k + 1], fx), lerp(values[k + w], values[k + w + 1], fx), fy);
}
function terrainSample(u, v, field) {
  const east = cosine * u + (sine * v) / tilt,
    north = sine * u - (cosine * v) / tilt;
  for (const g of groundGrids) {
    const x = (east - g.origin[0]) / g.step,
      y = (g.origin[1] - north) / g.step;
    if (x < 0 || y < 0 || x >= g.w - 1 || y >= g.h - 1) continue;
    if (field === "rough")
      return sampleGrid(g.rough, g.mw, g.mh, (x * (g.mw - 1)) / (g.w - 1), (y * (g.mh - 1)) / (g.h - 1)) / 255;
    return sampleGrid(field === "light" ? g.light : g.heights, g.w, g.h, x, y);
  }
  return field === "rough" ? 0 : field === "light" ? 128 : 1550;
}
function terrainOffset(u, v) {
  if (!terrainView || terrainState.paintingFlatGround) return 0;
  return (terrainSample(u, v, "height") - terrainView.base) * terrainView.gain;
}
// Invert the same vertical displacement used by the triangulated ground.
function terrainPickV(u, v) {
  if (!terrainView || terrainState.paintingFlatGround) return v;
  let g = v;
  for (let i = 0; i < 14; i++) {
    const next = v + terrainOffset(u, g);
    if (Math.abs(next - g) < 0.15) return next;
    g = lerp(g, next, 0.72);
  }
  return g;
}
function groundView() {
  if (!groundGrids.length || !viewport.width || !viewport.height) return null;
  const z = viewport.camera.z,
    base = terrainSample(viewport.camera.x, viewport.camera.y, "height");
  let rough = 0;
  const nx = z < 0.35 ? 19 : 7,
    ny = z < 0.35 ? 13 : 5;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const u = viewport.camera.x + ((i / (nx - 1) - 0.5) * viewport.width) / z,
        v = viewport.camera.y + ((j / (ny - 1) - 0.5) * viewport.height) / z;
      rough = Math.max(rough, terrainSample(u, v, "rough"));
    }
  if (rough < 0.12) return null;
  const gain = rise * lerp(1.72, 1.06, clamp((z - 0.24) / 1.18, 0, 1)) * Math.min(1, (rough - 0.12) / 0.5);
  // Determine which source rows will actually move into view. Smooth slopes require
  // little overscan at street level even when the absolute summit elevation is high.
  let pad = 4;
  for (let n = 0; n < 4; n++) {
    let extra = 0;
    for (let i = 0; i <= 16; i++)
      for (const sign of [-1, 1]) {
        const x = viewport.camera.x + ((i / 16 - 0.5) * viewport.width) / z;
        const v = viewport.camera.y + (sign * (viewport.height * 0.5 + pad)) / z;
        extra = Math.max(extra, sign * (terrainSample(x, v, "height") - base) * gain * z + 5);
      }
    if (extra <= pad + 2) break;
    pad = Math.min(Math.ceil(extra + 16), Math.max(viewport.height, 550));
  }
  return {
    base,
    gain,
    pad: Math.ceil(pad / 4) * 4,
  };
}
function beginTerrain() {
  const last = lastTerrainFrame;
  if (
    !last ||
    last.x !== viewport.camera.x ||
    last.y !== viewport.camera.y ||
    last.z !== viewport.camera.z ||
    last.w !== viewport.width ||
    last.h !== viewport.height ||
    last.grids !== groundGrids.length
  ) {
    requestTerrainForView();
    lastTerrainFrame = {
      x: viewport.camera.x,
      y: viewport.camera.y,
      z: viewport.camera.z,
      w: viewport.width,
      h: viewport.height,
      grids: groundGrids.length,
      view: groundView(),
    };
  }
  terrainView = lastTerrainFrame.view;
  if (!terrainView) return null;
  const target = {
    canvas: viewport.cityCanvas,
    ctx: viewport.city,
    h: viewport.height,
  };
  terrainState.terrainStage ??= document.createElement("canvas");
  viewport.height += terrainView.pad * 2;
  viewport.cityCanvas = terrainState.terrainStage;
  const h = Math.round(viewport.dpr * viewport.height),
    w = Math.round(viewport.dpr * viewport.width);
  if (terrainState.terrainStage.width !== w) terrainState.terrainStage.width = w;
  if (terrainState.terrainStage.height !== h) terrainState.terrainStage.height = h;
  viewport.city = terrainState.terrainStage.getContext("2d");
  terrainState.paintingFlatGround = true;
  return target;
}
function terrainMesh(h) {
  const pad = terrainView.pad,
    sourceH = h + 2 * pad,
    z = viewport.camera.z;
  const step = clamp(z * 80, 13, 46);
  const nx = Math.ceil(viewport.width / step),
    ny = Math.ceil(sourceH / step);
  const packed = new Float32Array((nx + 1) * (ny + 1) * 5);
  const index = new Uint32Array(nx * ny * 6);
  let k = 0;
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const fx = i / nx,
        fy = j / ny,
        v = viewport.camera.y + ((fy - 0.5) * sourceH) / z,
        u = viewport.camera.x + ((fx - 0.5) * viewport.width) / z;
      const lift = (terrainSample(u, v, "height") - terrainView.base) * terrainView.gain * z;
      const p = (j * (nx + 1) + i) * 5;
      packed[p] = fx * 2 - 1;
      packed[p + 1] = 1 - (2 * (fy * sourceH - pad - lift)) / h;
      packed[p + 2] = fx;
      packed[p + 3] = fy;
      packed[p + 4] = 1 + (terrainSample(u, v, "light") - 128) / 166;
      if (i < nx && j < ny) {
        const a = j * (nx + 1) + i,
          b = a + 1,
          c = a + nx + 1;
        index[k++] = a;
        index[k++] = b;
        index[k++] = c;
        index[k++] = c;
        index[k++] = b;
        index[k++] = c + 1;
      }
    }
  return {
    packed,
    index,
  };
}
let landscapeGPU;
function makeLandscapeGPU() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;
  const program = gl.createProgram();
  function attach(type, text) {
    const s = gl.createShader(type);
    gl.shaderSource(s, text);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program, s);
    gl.deleteShader(s);
  }
  attach(
    gl.VERTEX_SHADER,
    "#version 300 es\nin vec2 vertex;in vec2 textureUV;in float light;out vec2 uv;out float shade;void main(){uv=textureUV;shade=light;gl_Position=vec4(vertex,0.,1.);}",
  );
  attach(
    gl.FRAGMENT_SHADER,
    "#version 300 es\nprecision mediump float;uniform sampler2D ground;in vec2 uv;in float shade;out vec4 result;void main(){vec3 rgb=texture(ground,uv).rgb;result=vec4(rgb*shade,1.);}",
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const vertices = gl.createBuffer(),
    indices = gl.createBuffer(),
    texture = gl.createTexture();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  for (const [attr, size, offset] of [
    ["vertex", 2, 0],
    ["textureUV", 2, 8],
    ["light", 1, 16],
  ]) {
    const loc = gl.getAttribLocation(program, attr);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 20, offset);
  }
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
  for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR);
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    landscapeGPU = null;
    queueRedraw();
  });
  canvas.addEventListener("webglcontextrestored", () => {
    landscapeGPU = undefined;
    queueRedraw();
  });
  return {
    gl,
    canvas,
    vertices,
    indices,
  };
}
function renderMesh2D(target, mesh) {
  // Canvas-only devices use the same mesh. Adjacent faces share source pixels.
  const ctx = target.ctx,
    pts = mesh.packed,
    indices = mesh.index,
    srcH = terrainState.terrainStage.height / viewport.dpr;
  for (let k = 0; k < indices.length; k += 3) {
    const a = indices[k] * 5,
      b = indices[k + 1] * 5,
      c = indices[k + 2] * 5;
    const sx = (i) => pts[i + 2] * viewport.width,
      sy = (i) => pts[i + 3] * srcH,
      dy = (i) => ((1 - pts[i + 1]) * viewport.height) / 2;
    const bleed = 1.6 / viewport.dpr;
    const left = Math.max(0, Math.min(sx(a), sx(b), sx(c)) - bleed),
      right = Math.min(viewport.width, Math.max(sx(a), sx(b), sx(c)) + bleed);
    const top = Math.max(0, Math.min(sy(a), sy(b), sy(c)) - bleed),
      bottom = Math.min(srcH, Math.max(sy(a), sy(b), sy(c)) + bleed);
    if (Math.max(dy(a), dy(b), dy(c)) < 0 || Math.min(dy(a), dy(b), dy(c)) > viewport.height) continue;
    const x0 = sx(a),
      y0 = sy(a),
      xb = sx(b) - x0,
      xc = sx(c) - x0,
      yb = sy(b) - y0,
      yc = sy(c) - y0;
    const db = dy(b) - dy(a),
      dc = dy(c) - dy(a),
      det = xb * yc - xc * yb;
    const shear = (db * yc - dc * yb) / det,
      scale = (xb * dc - xc * db) / det;
    const cx = (sx(a) + sx(b) + sx(c)) / 3,
      cy = (dy(a) + dy(b) + dy(c)) / 3;
    ctx.save();
    ctx.beginPath();
    for (const i of [a, b, c]) {
      const dx = sx(i) - cx,
        dy0 = dy(i) - cy,
        extend = 1 + bleed / Math.max(1, Math.hypot(dx, dy0));
      const x = cx + dx * extend,
        y = cy + dy0 * extend;
      if (i === a) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.clip();
    ctx.transform(1, shear, 0, scale, 0, dy(a) - shear * x0 - scale * y0);
    ctx.drawImage(
      terrainState.terrainStage,
      left * viewport.dpr,
      top * viewport.dpr,
      (right - left) * viewport.dpr,
      (bottom - top) * viewport.dpr,
      left,
      top,
      right - left,
      bottom - top,
    );
    const shade = (pts[a + 4] + pts[b + 4] + pts[c + 4]) / 3;
    ctx.fillStyle =
      shade < 1
        ? "rgba(28,34,36," + Math.min(0.5, 1 - shade) + ")"
        : "rgba(255,244,218," + Math.min(0.3, (shade - 1) * 0.8) + ")";
    ctx.fillRect(left, top, right - left, bottom - top);
    ctx.restore();
  }
}
function finishTerrain(target) {
  if (!target) return;
  viewport.cityCanvas = target.canvas;
  viewport.city = target.ctx;
  viewport.height = target.h;
  terrainState.paintingFlatGround = false;
  const mesh = (lastTerrainFrame.mesh ??= terrainMesh(viewport.height));
  screenTransform(viewport.city);
  if (landscapeGPU === undefined) {
    try {
      landscapeGPU = makeLandscapeGPU();
    } catch {
      landscapeGPU = null;
    }
  }
  if (landscapeGPU) {
    const { gl, canvas, vertices, indices } = landscapeGPU;
    if (canvas.width !== viewport.cityCanvas.width) canvas.width = viewport.cityCanvas.width;
    if (canvas.height !== viewport.cityCanvas.height) canvas.height = viewport.cityCanvas.height;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.9, 0.88, 0.81, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (landscapeGPU.mesh !== mesh) {
      gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.packed, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.index, gl.DYNAMIC_DRAW);
      landscapeGPU.mesh = mesh;
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, terrainState.terrainStage);
    gl.drawElements(gl.TRIANGLES, mesh.index.length, gl.UNSIGNED_INT, 0);
    viewport.city.drawImage(canvas, 0, 0, viewport.width, viewport.height);
  } else {
    viewport.city.fillStyle = "#e8e0ce";
    viewport.city.fillRect(0, 0, viewport.width, viewport.height);
    renderMesh2D(target, mesh);
  }
  for (const marker of transitState.stationHits) {
    if (!marker.s) continue;
    const q = cameraPoint(marker.s.p, marker.s.lift);
    marker.x = q[0];
    marker.y = q[1];
  }
}
function terrainRegionClip(ctx) {
  if (!terrainView || terrainState.paintingFlatGround) return false;
  if (!lastTerrainFrame.clip) {
    const ring = new Path2D();
    for (let i = 0; i < 192; i++) {
      const a = (i * Math.PI) / 96,
        p = cameraPoint([
          metroOrigin[0] + regionRadius * Math.cos(a),
          metroOrigin[1] + regionRadius * Math.sin(a),
        ]);
      if (i) ring.lineTo(...p);
      else ring.moveTo(...p);
    }
    ring.closePath();
    lastTerrainFrame.clip = ring;
  }
  ctx.clip(lastTerrainFrame.clip);
  return true;
}

export function initTerrainState() {
  terrainState.terrainStage = null;
  terrainState.paintingFlatGround = false;
  terrainSources = scene.topography.grids
    .map((grid) => ({
      ...grid,
      rough: grid.mask ? Uint8Array.from(atob(grid.mask), (c) => c.charCodeAt(0)) : null,
      started: false,
      retryAt: 0,
    }))
    .sort((a, b) => a.step - b.step);
}

export { beginTerrain, finishTerrain, terrainOffset, terrainPickV, terrainRegionClip, terrainState };
