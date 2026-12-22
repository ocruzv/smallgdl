import { world, isEvent } from "../experiences/calendar.js";
import { busLayer, clamp, cosine, scene, sine, viewport } from "../core/viewport.js";
import { highEnoughToSee, localGroups, visibleBox } from "../tiles/metropolis.js";
import { pathInView, prepareStreetPath, streetPoint } from "./road-vehicles.js";
import { cameraPoint, segment } from "../render/geometry.js";
import { elapsed } from "./animation.js";
import { areaOnScreen } from "../render/architecture.js";

const pedestrianState = {
  streetLifeVisible: undefined,
  carsVisible: undefined,
};

let pathLife;
let walkingCache;
let walkersInView = [];
let lastPeople = 0;
let lastBikes = 0;
let lastBirds = 0;
function collectWalks() {
  walkersInView = [];
  const z = viewport.camera.z;
  if (z < 0.56 || !pedestrianState.streetLifeVisible) return;
  const localWalks = [];
  const [l, b, r, t] = visibleBox(205);
  for (let i = Math.floor(l / 512); i <= Math.floor(r / 512); i++)
    for (let j = Math.floor(b / 512); j <= Math.floor(t / 512); j++) {
      const k = i + "_" + j,
        rows = localGroups.get(i, j)?.walks;
      if (!rows) continue;
      let paths = walkingCache.get(k);
      if (!paths) {
        paths = rows.map(([bike, pts, activity = 0], n) => ({
          ...prepareStreetPath(pts, Math.abs(i * 2903 + j * 2957 + n * 347 + 7711)),
          bike,
          activity,
        }));
        walkingCache.set(k, paths);
      }
      for (const path of paths) {
        if (pathInView(path)) (path.activity ? localWalks : walkersInView).push(path);
      }
    }
  // Keep the same groups while the camera rests. Select from the whole view, including its edges.
  const limit = z < 1.1 ? 32 : 64;
  if (localWalks.length > limit) {
    const rank = (p) => Math.imul(p.seed, 2654435761) >>> 0;
    localWalks.sort((a, b) => rank(a) - rank(b));
    localWalks.length = limit;
  }
  walkersInView.push(...localWalks);
}
const clothes = ["#ad573f", "#f5ce69", "#517b80", "#d6c8ac", "#826e98", "#437748", "#9f5548", "#667e9a"];
function paintWalker(p, angle, seed, step, bike, shopping = false) {
  const [x, y] = cameraPoint(p),
    z = viewport.camera.z,
    s = z * 1.28;
  const direction = Math.cos(angle) * cosine + Math.sin(angle) * sine < 0 ? -1 : 1;
  const shirt = clothes[seed % clothes.length],
    skin = ["#aa7756", "#c39369", "#926547", "#d8a27b"][seed % 4];
  const ctx = busLayer;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * direction, s);
  ctx.beginPath();
  ctx.ellipse(0.42, 0.08, bike ? 1.2 : 0.58, 0.24, -0.15, 0, 2 * Math.PI);
  ctx.fillStyle = "#3c342647";
  ctx.fill();
  ctx.lineCap = "round";
  const line = (a, b, c, d, color, w) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(a, b);
    ctx.lineTo(c, d);
    ctx.stroke();
  };
  if (bike) {
    for (const cx of [-0.81, 0.78]) {
      ctx.beginPath();
      ctx.ellipse(cx, -0.45, 0.36, 0.42, 0, 0, 2 * Math.PI);
      ctx.strokeStyle = "#383f3c";
      ctx.lineWidth = 0.13;
      ctx.stroke();
    }
    line(-0.8, -0.46, -0.29, -1.06, shirt, 0.16);
    line(-0.3, -1.06, 0.04, -0.48, shirt, 0.16);
    line(0.04, -0.48, 0.57, -0.98, shirt, 0.16);
    line(0.55, -1.16, 0.78, -0.45, "#56574d", 0.12);
    line(-0.18, -1.22, 0.23, -0.93, "#394750", 0.22);
    line(0.23, -0.93, 0.05 + step * 0.18, -0.51, "#37424a", 0.17);
    line(-0.2, -1.2, 0.14, -1.77, shirt, 0.4);
    line(0.16, -1.7, 0.6, -1.17, skin, 0.17);
  } else {
    line(-0.08, -0.87, -step * 0.35, -0.05, "#384a52", 0.2);
    line(0.09, -0.86, step * 0.35, -0.05, "#535653", 0.21);
    line(-0.02, -0.84, 0.03, -1.57, shirt, 0.46);
    line(0.05, -1.46, -step * 0.29, -0.96, skin, 0.15);
    if (seed % 6 === 0 || (shopping && seed % 3 === 0)) {
      ctx.fillStyle = "#9b623c";
      ctx.fillRect(0.17, -0.92, 0.35, 0.44);
    }
  }
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(bike ? 0.22 : 0.03, bike ? -1.99 : -1.83, 0.22, 0.25, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = seed % 7 === 0 ? "#d6ae68" : "#483e35";
  ctx.beginPath();
  ctx.ellipse(bike ? 0.2 : 0, bike ? -2.12 : -1.98, 0.24, 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  if (world.rain && !bike) {
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.ellipse(0, -2.28, 0.87, 0.54, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fff7da";
    ctx.lineWidth = 0.08;
    ctx.stroke();
  }
  ctx.restore();
}
function animateFootTraffic() {
  lastPeople = lastBikes = lastBirds = 0;
  const z = viewport.camera.z;
  if (!pedestrianState.streetLifeVisible || z < 0.56) return;
  for (const tr of walkersInView) {
    if ((world.minutes < 300 || isEvent("madrugada")) && tr.seed % 4 !== 0) continue;
    const shopping = tr.activity === 2;
    const count = tr.bike ? 1 : Math.min(5, Math.ceil(tr.total / 54) + Number(shopping));
    for (let i = 0; i < count; i++) {
      const k = tr.seed + i * 79,
        v = (tr.bike ? 3.5 : 1.12) + (k % 11) * 0.036;
      const stop = tr.bike ? 1.5 : shopping ? 8 + (k % 6) : 4.5,
        leg = tr.total / v,
        cycle = leg + stop;
      const s = (elapsed + ((k * 0.391) % 1) * 2 * cycle) % (2 * cycle),
        back = s > cycle,
        phase = back ? s - cycle : s;
      const dist = clamp(phase * v, 0, tr.total),
        { p, angle } = streetPoint(tr, back ? tr.total - dist : dist);
      const [x, y] = cameraPoint(p);
      if (x < -6 || x > viewport.width + 6 || y < -6 || y > viewport.height + 6 || !highEnoughToSee(p, 2.1))
        continue;
      paintWalker(
        p,
        angle + (back ? Math.PI : 0),
        k,
        phase > leg ? 0 : Math.sin(dist * 3.45),
        tr.bike,
        shopping,
      );
      if (tr.bike) lastBikes++;
      else lastPeople++;
    }
  }
  const [cx, cy] = pathLife.plaza;
  if (world.event?.id === "campanas" || z < 1.05 || !areaOnScreen(pathLife.plaza, 40)) return;
  for (let i = 0; i < 11; i++) {
    const t = (elapsed + i * 0.3) % 33,
      air = t < 6 ? Math.sin((Math.PI * t) / 6) : 0,
      a = i * 2.4,
      r = 2 + (i % 5) * 0.85;
    const p = [
      cx + Math.cos(a) * r + Math.sin(t * 0.78) * air * 10,
      cy + Math.sin(a) * r + Math.sin(t * 0.42) * air * 7,
    ];
    const h = 0.25 + air * (3.5 + (i % 3));
    if (!highEnoughToSee(p, h + 0.45)) continue;
    const [x, y] = cameraPoint(p, h),
      w = (0.43 + air * 0.41) * z,
      flap = air * Math.cos(t * 15 + i) * w * 0.9;
    const body = i % 4 === 0 ? "#f1e9d8" : "#656365";
    busLayer.fillStyle = body;
    busLayer.beginPath();
    busLayer.ellipse(x, y, w * 0.55, w * 0.34, -0.25, 0, 2 * Math.PI);
    busLayer.fill();
    if (air > 0.08) {
      segment(busLayer, [x - w, y + flap], [x, y], body, 0.37 * z);
      segment(busLayer, [x, y], [x + w, y + flap * 0.8], body, 0.32 * z);
    } else {
      busLayer.beginPath();
      busLayer.arc(x + w * 0.42, y - 0.22 * z, 0.15 * z, 0, 2 * Math.PI);
      busLayer.fill();
    }
    lastBirds++;
  }
}

export function initPedestrianState() {
  pathLife = scene.streetLife;
  walkingCache = new Map();
  pedestrianState.streetLifeVisible = true;
  pedestrianState.carsVisible = true;
}

export { animateFootTraffic, collectWalks, paintWalker, pathLife, pedestrianState };
