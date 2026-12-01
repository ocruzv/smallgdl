import { busLayer, clamp, lerp, motion, plane, viewport } from "../core/viewport.js";
import { cameraPoint, polygon, prism, screenTransform, segment } from "../render/geometry.js";
import { metroClip } from "../tiles/metropolis.js";
import { animateFootTraffic } from "./pedestrians.js";
import { animateStreets } from "./road-vehicles.js";
import { drawTransitVehicles } from "./transit.js";
import { drawAircraft } from "../sky/flights.js";
import { drawWeather } from "../sky/weather.js";
import { arrivalState } from "../core/arrival.js";
import { gestureTimer, scenePaintTime } from "../core/navigation.js";

const clockState = {
  playing: undefined,
  multiplier: undefined,
  drawnBuses: undefined,
};

function along(route, phase) {
  let seconds = phase;
  let at;
  for (const { start, d } of route.pauses) {
    if (phase < start) break;
    if (phase < start + route.dwell) {
      at = d;
      break;
    }
    seconds -= route.dwell;
  }
  const meter = at ?? clamp(seconds * route.speed, 0, route.total);
  const next = route.distance.findIndex((d) => d > meter);
  const i = next < 1 ? route.points.length - 1 : next;
  const a = route.points[i - 1],
    b = route.points[i];
  const t = clamp((meter - route.distance[i - 1]) / (route.distance[i] - route.distance[i - 1] || 1), 0, 1);
  return {
    point: [lerp(a[0], b[0], t), lerp(a[1], b[1], t)],
    heading: Math.atan2(b[1] - a[1], b[0] - a[0]),
    fade: clamp(
      Math.min(
        1,
        meter / 20,
        (route.total - meter) / 20,
        Math.max(route.entry - meter, meter - route.exit) / 8,
      ),
      0,
      1,
    ),
  };
}
let elapsed = 0;
let lastTime = 0;
let animation = 0;
let frameTimer = 0;
let nextFrame = 0;
function vehicleRect(p, angle, l, w, offset = 0) {
  const x = Math.cos(angle),
    y = Math.sin(angle);
  return [
    [-l / 2, -w / 2],
    [l / 2, -w / 2],
    [l / 2, w / 2],
    [-l / 2, w / 2],
    [-l / 2, -w / 2],
  ].map(([u, v]) => [p[0] + (u + offset) * x - v * y, p[1] + (u + offset) * y + v * x]);
}
function drawBus(point, angle, busPaint = null) {
  const z = viewport.camera.z;
  const size = clamp(1.57 / z, 1.16, 2.85);
  const l = 8.5 * size,
    w = 3.55 * size,
    h = 3.65 * size;
  const roofA = vehicleRect(point, angle, l, w, l * 0.53);
  const roofB = vehicleRect(point, angle, l, w, -l * 0.53);
  const joint = vehicleRect(point, angle, l * 0.23, w * 0.79);
  const under = vehicleRect(point, angle, l * 2.12, w * 1.29).map((p) => {
    const [x, y] = cameraPoint(p);
    return [x + 2.4, y + 1.3];
  });
  polygon(busLayer, under, "#41342764");
  prism(busLayer, [joint], [], 0.3, h * 0.91, ["#5c4d49", "#49373a", "#3e3131"]);
  const paint = busPaint || ["#37a9a9", "#267681", "#245563"];
  const halves = [roofA, roofB].sort((a, b) => plane(a[0])[1] - plane(b[0])[1]);
  for (const part of halves) {
    prism(busLayer, [part], [], 0.3, h, paint);
    const nearSide = plane(part[0])[1] > plane(part[3])[1] ? [part[0], part[1]] : [part[3], part[2]];
    const [a, b] = nearSide;
    const at = (t, high) => cameraPoint([lerp(a[0], b[0], t), lerp(a[1], b[1], t)], h * high);
    polygon(busLayer, [at(0.03, 0.41), at(0.97, 0.41), at(0.97, 0.82), at(0.03, 0.82)], "#29484f");
    for (const division of [0.23, 0.48, 0.72])
      segment(busLayer, at(division, 0.43), at(division, 0.82), "#b5d0c3", 0.26 * z);
    segment(busLayer, at(0.04, 0.36), at(0.96, 0.36), "#d7dbc4", 0.38 * z);
    const middle = [(part[0][0] + part[2][0]) / 2, (part[0][1] + part[2][1]) / 2];
    const vent = vehicleRect(middle, angle, l * 0.34, w * 0.47).map((p) => cameraPoint(p, h + 0.1));
    polygon(busLayer, vent, "#a8c6ba", "#648d8d", 0.3 * z);
  }
  segment(busLayer, cameraPoint(roofA[1], h * 0.69), cameraPoint(roofA[2], h * 0.69), "#293837", 2.1);
  segment(busLayer, cameraPoint(roofA[1], 0.55), cameraPoint(roofA[2], 0.55), "#fbe7a7", 1.4);
}
function drawVehicles() {
  screenTransform(busLayer);
  busLayer.clearRect(0, 0, viewport.width, viewport.height);
  if (arrivalState.arrivalFlight) return;
  busLayer.save();
  metroClip(busLayer);
  animateFootTraffic();
  animateStreets();
  busLayer.restore();
  drawTransitVehicles();
  drawAircraft();
  drawWeather();
}
function tick(now) {
  animation = 0;
  if (!clockState.playing || document.hidden) return;
  if (lastTime) elapsed += Math.min((now - lastTime) / 1000, 0.25) * clockState.multiplier;
  lastTime = now;
  // A camera render paints its own overlay in this frame.
  if (!gestureTimer && !viewport.staticFrame && scenePaintTime !== now) drawVehicles();
  const interval = 1000 / (viewport.camera.z < 0.31 ? 12 : 30);
  nextFrame += interval;
  if (nextFrame <= now) nextFrame = now + interval;
  frameTimer = setTimeout(
    () => {
      frameTimer = 0;
      if (clockState.playing && !document.hidden) animation = requestAnimationFrame(tick);
    },
    Math.max(0, nextFrame - performance.now() - 7),
  );
}
function syncPlay() {
  const play = document.querySelector("#play");
  play.querySelector("use").setAttribute("href", clockState.playing ? "#icon-pause" : "#icon-play");
  play.querySelector("span").textContent = clockState.playing ? "Pausar" : "Reproducir";
  play.title = clockState.playing ? "Pausar" : "Reproducir";
  play.setAttribute("aria-label", play.title);
  clearTimeout(frameTimer);
  cancelAnimationFrame(animation);
  frameTimer = animation = lastTime = 0;
  if (clockState.playing && !document.hidden) {
    nextFrame = performance.now();
    animation = requestAnimationFrame(tick);
  }
}

export function initClockState() {
  clockState.playing = !motion.matches;
  clockState.multiplier = 1;
  clockState.drawnBuses = [];
  document.addEventListener("visibilitychange", syncPlay);

  // Reproject the last painted scene during a drag. A small overscanned backdrop
  // supplies newly exposed strips until the detailed map catches up.
}

export { clockState, drawVehicles, elapsed, syncPlay };
