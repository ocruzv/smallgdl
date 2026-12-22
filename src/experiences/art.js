import { busLayer as g, viewport, clamp } from "../core/viewport.js";
export const tau = 2 * Math.PI;
export const ease = (t) => clamp(t, 0, 1) ** 2 * (3 - 2 * clamp(t, 0, 1));
export function dot(x, y, r, color, h = r) {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, r, h, 0, 0, tau);
  g.fill();
}
export function stroke(x, y, u, v, c, w) {
  g.strokeStyle = c;
  g.lineWidth = w;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(u, v);
  g.stroke();
}
export function box(x, y, w, h, c) {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
}
export function shape(points, c) {
  g.beginPath();
  g.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
  g.closePath();
  g.fillStyle = c;
  g.fill();
}
export function glow(x, y, r, color = "#ffc352", alpha = 1) {
  const spr = glows.get(color) || makeLight(color);
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.globalCompositeOperation = "lighter";
  g.drawImage(spr, x - r, y - r, r * 2, r * 2);
  g.restore();
}
const glows = new Map();
function makeLight(color) {
  const c = document.createElement("canvas");
  c.width = c.height = 96;
  const ctx = c.getContext("2d"),
    grad = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  grad.addColorStop(0, color);
  grad.addColorStop(0.18, color + "99");
  grad.addColorStop(1, color + "00");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 96, 96);
  glows.set(color, c);
  return c;
}
export function planeScreen(u, v) {
  const { x, y, z } = viewport.camera;
  return [(u - x) * z + viewport.width / 2, (v - y) * z + viewport.height / 2];
}
export function local(x, y, scale, draw) {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.lineCap = "round";
  g.lineJoin = "round";
  draw();
  g.restore();
}
const shirts = ["#ef6447", "#276986", "#f8d075", "#2b7d64", "#fff2d5", "#815488"];
export function person(x, y, i, t, scale = 1, bag = false, umbrella = false) {
  const c = shirts[i % shirts.length],
    step = Math.sin(t * 6 + i) * 0.32 * scale;
  dot(x, y, 0.55 * scale, "#34242362", 0.21 * scale);
  stroke(x, y - scale, x + step, y, "#364255", 0.28 * scale);
  stroke(x, y - scale, x - step, y, "#435264", 0.24 * scale);
  stroke(x, y - 1.55 * scale, x, y - 0.8 * scale, c, 0.62 * scale);
  dot(x, y - 1.87 * scale, 0.28 * scale, "#a56845");
  dot(x, y - 2.01 * scale, 0.3 * scale, "#443126", 0.17 * scale);
  if (bag) {
    box(x + 0.18 * scale, y - 1.04 * scale, 0.63 * scale, 0.68 * scale, "#f3dda1");
    box(x + 0.27 * scale, y - 1.17 * scale, 0.42 * scale, 0.21 * scale, c);
  }
  if (umbrella) {
    dot(x, y - 2.2 * scale, 1.1 * scale, c, 0.68 * scale);
    dot(x, y - 2.45 * scale, 0.18 * scale, "#fff1c3");
  }
}
export function dog(x, y, t, scale = 1) {
  local(x, y, scale, () => {
    const fur = "#c57a38",
      cream = "#ffe0a3",
      q = Math.sin(t * 10);
    dot(0, 0.08, 1.7, "#2a20224d", 0.46);
    for (const k of [-1, 1]) {
      stroke(k * 0.68, -0.93, k * 0.72 + q * 0.27, 0, "#723829", 0.34);
      stroke(k * 0.74, -0.85, k * 0.68 - q * 0.27, -0.08, cream, 0.32);
    }
    stroke(-0.7, -1, -1.5, -1.7 + 0.39 * Math.sin(t * 12), fur, 0.35);
    dot(0, -1, 1.16, fur, 0.64);
    dot(0.73, -1.14, 0.47, cream, 0.57);
    dot(1, -1.87, 0.81, fur, 0.76);
    shape([0.37, -2.1, 0.3, -2.98, 0.98, -2.4], "#753b29");
    shape([1.15, -2.41, 1.7, -2.91, 1.71, -1.97], "#753b29");
    dot(1.58, -1.65, 0.53, cream, 0.35);
    dot(1.42, -2.05, 0.14, "#281d1b");
    dot(2, -1.77, 0.16, "#281d1b");
    stroke(0.57, -1.47, 1.28, -1.2, "#bd2e29", 0.24);
  });
}
export function steam(x, y, t) {
  for (let j = 0; j < 4; j++) {
    const f = (t * 0.45 + j * 0.25) % 1;
    g.save();
    g.globalAlpha = 0.83 * (1 - f);
    g.beginPath();
    g.moveTo(x + j * 0.38, y - f * 6);
    g.bezierCurveTo(x - 2, y - 2 - f * 6, x + 3, y - 3 - f * 6, x + Math.sin(t + j), y - 5 - f * 6);
    g.strokeStyle = "#fff7e5";
    g.lineWidth = 0.31 + f * 0.64;
    g.stroke();
    g.restore();
  }
}
export function cart(x, y, c, t) {
  dot(x, y, 3.8, "#3c28274f", 1.4);
  for (const a of [-2, 2]) {
    dot(x + a, y - 0.48, 0.76, "#534338");
    dot(x + a, y - 0.48, 0.38, "#e6dab0");
    stroke(x + a, y - 2, x + a, y - 5, "#6b4835", 0.23);
  }
  box(x - 2.85, y - 2.65, 5.7, 1.8, c);
  box(x - 2.85, y - 2.72, 5.7, 0.39, "#f8d897");
  dot(x, y - 2.99, 1.19, "#b7b9a1", 0.52);
  dot(x, y - 3.12, 1.02, "#953e27", 0.32);
  for (let k = 0; k < 7; k++) box(x - 3.5 + k, y - 5.75, 1.02, 1.43, k % 2 ? c : "#fff0c6");
  steam(x, y - 3, t);
}
