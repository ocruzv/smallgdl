import { busLayer as g, clamp, viewport } from "../core/viewport.js";
import { metro } from "../tiles/metropolis.js";
import { cameraPoint } from "../render/geometry.js";
import { matuteCentre } from "../render/crossings.js";
import { world } from "./calendar.js";
import { dot, stroke, glow, planeScreen, local, tau, ease } from "./art.js";

// Coordinates relative to the middle of the illustrated fountain. The plumes
// and landing rings stay registered with the seven nozzles at any zoom.
const jets = [
  [-18.4, 19.5],
  [-13, 18.3],
  [-10, 22.5],
  [2.7, 24.4],
  [10.4, 22.6],
  [12.9, 18.3],
  [17.9, 19.4],
];
export function fountain(t) {
  const z = viewport.camera.z;
  if (z < 1.3) return;
  const [l, v, w, h] = metro.plates.minerva;
  const [x, y] = planeScreen(l + w / 2, v + h / 2);
  if (x < -42 * z || x > viewport.width + 42 * z || y < -42 * z || y > viewport.height + 42 * z) return;
  const night = world.night;
  local(x, y, z, () => {
    if (night > 0.1) {
      glow(0.3, 7, 18, "#ffb95e", 0.5 * night);
      for (let i = 0; i < 22; i++) {
        const a = (tau * i) / 22;
        const u = 31 * Math.cos(a),
          v = 11 + 19 * Math.sin(a);
        if (v < 6 && Math.abs(u) < 9) continue;
        glow(u, v, 4.5, "#ffbb64", night * 0.74);
        dot(u, v, 0.3, "#ffdb94");
      }
    }
    for (const [i, [u, v]] of jets.entries()) {
      const lift = 7.2 + Math.sin(t * 1.7 + i) * 0.64;
      if (night > 0.1) glow(u, v - 2.6, 8, "#60e9ff", night * 0.54);
      for (let j = 0; j < 19; j++) {
        const f = (t * 0.53 + j * 0.618) % 1;
        const x = u + Math.sin(j * 9 + i) * f * 1.8;
        const y = v - 4 * lift * f * (1 - f);
        stroke(x, y, x + 0.08, y + (f - 0.5) * 1.4, night > 0.5 ? "#bdfaffbd" : "#ecffff99", 0.17);
      }
      const f = (t * 0.83 + i * 0.61) % 1;
      g.beginPath();
      g.ellipse(u, v, f * 2.8, 0.72 * f, 0, 0, tau);
      g.strokeStyle = "rgba(218,248,255," + (0.78 - f * 0.75) + ")";
      g.lineWidth = 0.18;
      g.stroke();
    }
  });
}
export function floodedApproaches(t) {
  // Projected axis of López Mateos. Leave the median and the section
  // beneath the elevated deck unpainted.
  local(...cameraPoint(matuteCentre), viewport.camera.z, () => {
    const level = ease(t / 3.1);
    for (const dir of [-1, 1]) {
      const end = (49 + 31 * level) * dir;
      const start = dir * 15;
      for (const side of [-1, 1]) {
        g.save();
        const u = dir * -4 + side * 5;
        g.beginPath();
        for (const sign of [-1, 1]) {
          for (let i = 0; i <= 28; i++) {
            const a = (sign > 0 ? i : 28 - i) / 28;
            const v = start + (end - start) * a;
            const span = (3.76 + 0.5 * Math.sin(v * 0.7) + 0.3 * Math.sin(v * 1.9 + t)) * (1 - a ** 6);
            const x = u + 0.3 * v + sign * span;
            g.lineTo(x, v - x * 0.15);
          }
        }
        g.closePath();
        g.clip();
        const fill = g.createLinearGradient(0, start, 0, end);
        fill.addColorStop(0, "#1a3d48eb");
        fill.addColorStop(0.14, "#317283e0");
        fill.addColorStop(0.48, "#799da8d9");
        fill.addColorStop(1, "#83b1bd6b");
        g.fillStyle = fill;
        g.fillRect(-54, -100, 108, 200);
        for (let i = 0; i < 67; i++) {
          const v = start + (end - start) * ((i * 0.3917) % 1);
          const x = u + v * 0.3 + Math.sin(i * 17) * 3.65;
          const y = v - 0.15 * x;
          if (i % 2) {
            stroke(x - 1, y, x + Math.cos(t * 3 + i), y - 0.15, i % 3 ? "#daeee854" : "#07344566", 0.19);
          } else {
            const f = (t * 1.2 + i * 0.472) % 1;
            g.beginPath();
            g.ellipse(x, y, f * 1.45, 0.63 * f, -0.09, 0, tau);
            g.strokeStyle = "rgba(225,252,255," + (0.76 - f * 0.73) + ")";
            g.lineWidth = 0.15;
            g.stroke();
          }
        }
        g.restore();
      }
    }
    if (t > 0.6) {
      const y = -23 - level * 11 + 1.6 * Math.sin(t * 0.71);
      local(0.3 * y - 0.9, y, clamp(level * 1.5, 0.15, 1.5), () => {
        g.rotate(0.12 * Math.sin(t * 2));
        dot(0, 0.6, 2.4, "#16363888", 0.42);
        dot(0, 0, 1.85, "#f1a31c", 0.93);
        dot(-0.25, -0.17, 1, "#ffcf31", 0.58);
        dot(0.9, -1.27, 1.1, "#ffda37");
        dot(1.9, -1, 0.6, "#ec6721", 0.27);
        dot(1.28, -1.64, 0.16, "#372514");
      });
    }
  });
}
