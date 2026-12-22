import { busLayer as g, scene, viewport, clamp } from "../core/viewport.js";
import { matuteCentre } from "../render/crossings.js";
import { paintWalker } from "../mobility/pedestrians.js";
import { elapsed } from "../mobility/animation.js";
import { cameraPoint } from "../render/geometry.js";
import { isEvent } from "./calendar.js";
import { box, dot, glow, stroke, person, local, tau, ease, shape } from "./art.js";

function flag(x, y, c, t, h = 5) {
  stroke(x, y, x, y - h, "#674838", 0.23);
  shape([x, y - h, x + 2.7, y - h + Math.sin(t * 5) * 0.46, x + 2.6, y - h + 2, x, y - h + 1.6], c);
}
function confetti(x, y, w, h, t) {
  const colors = ["#e93529", "#fff1b5", "#467fcb", "#f6a72b", "#fafff4"];
  for (let i = 0; i < 95; i++) {
    const f = (t * 0.24 + i * 0.347) % 1,
      u = x + w * (Math.sin(i * 84) * 0.48 + 0.06 * Math.sin(t * 4 + i)),
      v = y + h * f;
    stroke(
      u,
      v,
      u + w * 0.007 * Math.cos(t * 4 + i),
      v + w * 0.007 * Math.sin(t * 4 + i),
      colors[i % 5],
      w * 0.004,
    );
  }
}
function horse(x, y, a, t, i) {
  local(x, y, 1.7, () => {
    if (Math.sin(a) > 0) g.scale(-1, 1);
    const beat = t * 9 + i * 3.8,
      coat = i % 3 ? "#664532" : "#986546";
    dot(0, 0, 2.5, "#34251e55", 0.6);
    g.translate(0, -Math.abs(Math.sin(beat)) * 0.52);
    for (const d of [-1, 1])
      for (const k of [-1, 1]) {
        const q = Math.sin(beat + k * 1.3) * d;
        stroke(1.25 * d, -1.74, 1.25 * d + q * 0.64, -1, "#422f25", 0.33);
        stroke(1.25 * d + q * 0.64, -1, 1.37 * d + q, -0.19, coat, 0.27);
      }
    stroke(-1.3, -1.98, -2.63, -1.5 + Math.sin(beat) * 0.6, "#37251e", 0.54);
    dot(0, -1.97, 1.87, coat, 0.89);
    stroke(1, -2.1, 1.56, -3.54, coat, 0.89);
    stroke(1.53, -3.64, 2.48, -3.15, coat, 0.73);
    dot(1.64, -3.8, 0.12, "#f7daa2");
    stroke(-1, -2.68, 0.9, -2.65, "#d7a971", 0.17);
    stroke(1.31, -3.57, 1.23, -4.16, "#53372a", 0.22);
  });
}
export function stadium(akron, t) {
  const z = viewport.camera.z;
  if (!akron) {
    for (let i = 0; i < 180; i++) {
      const a = (i * tau) / 180,
        wave = Math.max(0, Math.cos(a - t * 1.4)) ** 18;
      for (let row = 0; row < 4; row++) {
        const r = 1 - row * 0.056;
        const x = 78 * r * Math.cos(a),
          y = 47 * r * Math.sin(a) + 10 * Math.cos(a) - 7 + row * 2.2;
        const top = y - 1.5 - wave * 7;
        stroke(x, y, x, top, wave > 0.4 ? "#fffadd" : i % 2 ? "#a92022" : "#292931", 1.5);
        dot(x, top, 0.7, "#f6c779");
      }
    }
  } else {
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12;
      const x = 99 * Math.cos(a),
        y = 59 * Math.sin(a) + 21 * Math.cos(a) - 11;
      glow(x, y, 24, "#fff0af", 0.9);
      dot(x, y, 2, "#fffde8");
    }
    const fade = ease(t / 4);
    for (let i = 0; i < 1000; i++) {
      const a = i * 2.4,
        f = ((t * 0.04 + i * 0.0191) % 1) * fade,
        r = 1 + f * 0.55;
      const x = 128 * r * Math.cos(a),
        y = 78 * r * Math.sin(a) + 21 * Math.cos(a) + 4;
      dot(x, y, clamp(1.4 / z, 0.54, 1.1), i % 3 ? "#fff2ca" : "#d94038");
    }
    confetti(0, -76, 185, 103, t);
  }
}
export function fiesta(id, t, count) {
  switch (id) {
    case "festejo":
      for (let i = 0; i < 42 * count; i++) {
        const a = i * 2.399,
          r = 32 + 3 * (i % 5) + 12 * (1 - ease(t / 3)),
          x = Math.cos(a) * r,
          y = Math.sin(a) * r * 0.63 + 3;
        person(x, y - Math.max(0, Math.sin(t * 4 + i)) * 0.65, i % 2 ? 0 : 4, t, 1.28);
        if (i % 7 === 0) flag(x, y, i % 2 ? "#e43129" : "#fff9dc", t + i);
      }
      if (count === 3) {
        const lift = ease(t / 1.5), x = -4 - 5 * lift, y = -25 - lift * 6;
        stroke(-2, -25, x, y, "#496a5b", 1.9);
        stroke(x + 1, y + 9, x - 1.4, y - 13, "#906730", 0.55);
        shape([x - 1.9, y - 16, x, y - 12, x - 2.6, y - 12], "#e4bf65");
        confetti(0, -39, 75, 64, t);
      }
      break;
    case "estampida":
      for (let i = 0; i < 14; i++) {
        const f = clamp((t - 0.1 * i) / 9, 0, 1),
          a = f * tau;
        if (f <= 0 || f >= 1) continue;
        const x = (38 + (i % 3) * 1.8) * (1 - Math.cos(a));
        const y = 24 * Math.sin(a) - 0.46 * x + (i % 4) * 1.55;
        horse(x, y, a + Math.PI, t, i);
      }
      break;
    case "ola":
      stadium(false, t);
      break;
    case "partido":
      stadium(true, t);
      break;
    case "tianguis":
      for (let i = 0; i < 16; i++) {
        const x = -38 + i * 4.3,
          y = 24 - i * 2.6;
        const c = ["#c74833", "#197769", "#d69035", "#bb5474"][i % 4];
        box(x - 2, y - 3, 4.4, 2.5, "#ddc49a");
        shape([x - 3, y - 4, x + 0.5, y - 6.4, x + 4, y - 4.6, x + 0.3, y - 2], c);
        stroke(x - 2.9, y - 4, x + 0.34, y - 2, "#ffe3ab", 0.41);
        person(x + 3 + Math.sin(t + i), y + 2, i, t, 1.35, true);
      }
      break;
    case "romeria":
      for (let i = 0; i < 186; i++) {
        const d = (i * 2.53 + (55 - ((t * 1.55) % 55))) % 55;
        const x = 16 + 0.8 * d + (i % 7) * 1.06,
          y = 4 - 0.57 * d + (i % 7) * 0.69;
        person(x, y, i, t, 1.08);
        if (i % 37 === 0) flag(x, y, "#659cc2", t, 4);
      }
      break;
    case "fil":
      for (let i = 0; i < 82; i++) {
        const x = ((i * 7.17 + t * (1.3 + (i % 3) * 0.2)) % 109) - 86,
          y = 109 + 0.24 * x + Math.sin(i * 53) * 6;
        person(x, y, i, t, 1.66, true);
      }
      break;
    case "jirafa": {
      const escape = count > 1 || t % 60 > 50;
      const a = escape ? Math.min(1, (t % 60 > 50 ? (t % 60) - 50 : t) * 0.22) : 0;
      local(70 * a, 25 * a + Math.sin(t) * 2, 2, () => {
        const c = "#e3a340";
        dot(0, 0, 5, "#352b1d66", 1.6);
        for (const d of [-1, 1])
          for (const k of [-1, 1])
            stroke(d * 2, -5, d * 2 + k * 0.5 + Math.sin(t * 5 + k) * a, 0, "#a97334", 0.49);
        dot(0, -6, 3.6, c, 1.92);
        stroke(2, -6, 3 + Math.sin(t) * 0.51, -13, c, 1.68);
        for (let j = 0; j < 6; j++) dot(2.2 + j * 0.13, -7 - j, 0.45, "#97532a");
        for (let j = 0; j < 5; j++) dot(j - 2, -6 + Math.sin(j), 0.56, "#97532a");
        for (let j = 0; j < 2; j++) stroke(2.8 + j, -13, 2.5 + j, -15, "#935323", 0.45);
        dot(3.7, -13, 2, c, 1.08);
        dot(4.22, -13.38, 0.26, "#261e1a");
        dot(5.4, -12.76, 0.78, "#824024", 0.6);
      });
      break;
    }
  }
}
// A short section aligned with the gap between the two surveyed park polygons.
export function onCycleRoute([x, y]) {
  return x > -1640 && x < -1110 && Math.abs(y - (-212 + (x + 1335) * 0.017)) < 15;
}
export function ride() {
  if (!isEvent("via") || viewport.camera.z < 0.65) return;
  for (let i = 0; i < 104; i++) {
    const d = i % 2 ? 1 : -1;
    const u = (((elapsed * 4 + i * 47.73) % 500) - 250) * d;
    const p = [u - 1335, -212 + 0.017 * u - d * (2 + (i % 5))];
    const [x, y] = cameraPoint(p);
    if (x > 0 && x < viewport.width && y > 0 && y < viewport.height)
      paintWalker(p, d === 1 ? 0 : Math.PI, i, Math.sin(elapsed * 4 + i), true);
  }
}
export function trafficJam(t, level) {
  for (let lane = -1; lane <= 1; lane++) {
    const d = lane === 1 ? -1 : 1;
    const length = level * 32 + 19;
    for (let i = 0; i < Math.floor(length / 7); i++) {
      const seed = Math.abs(i * 17 + lane * 137);
      const a =
        25 +
        ((length +
          ((i * 7 + lane * 2.65 + Math.sin(seed) * 0.5 - d * (t * 0.48 + Math.sin(t) * 0.35)) % length)) %
          length);
      const pos = [matuteCentre[0] + a * 0.504 + lane * 3.45, matuteCentre[1] + a * 0.864 - lane * 2];
      const [x, y] = cameraPoint(pos);
      local(x, y, viewport.camera.z, () => {
        g.rotate(-1.91);
        if (d === 1) g.scale(-1, 1);
        const color = ["#eee9d8", "#385b6a", "#993d2c", "#777b7f", "#e8ebdf", "#795e43", "#c0bdb5"][seed % 7];
        dot(0.2, 0.22, 2.65, "#36313477", 1.36);
        box(-2.46, -0.85, 4.98, 1.87, "#393434");
        box(-2.38, -1.26, 4.78, 1.86, color);
        box(-1.66, -1.28, 3.15, 1.88, "#374a4b");
        box(-1.08, -1.52, 1.97, 1.85, color);
        for (const yy of [-1, 0.3]) {
          dot(2.19, yy, 0.17, "#fff2b1");
          dot(-2.26, yy, 0.22, "#ff3823");
        }
      });
    }
  }
}
export function morse(t) {
  const code = "--. -.. .-..";
  let beat = Math.floor(t * 6) % 38,
    on = false;
  for (const symbol of code) {
    const dur = symbol === "-" ? 3 : 1;
    if (beat < dur) {
      on = symbol !== " ";
      break;
    }
    beat -= dur + 1;
    if (beat < 0) break;
  }
  if (!on) return;
  for (const mast of scene.topography.masts) {
    const [x, y] = cameraPoint(mast.point, mast.height);
    glow(x, y, 12, "#ff5b37", 0.85);
    dot(x, y, 2, "#fff6de");
  }
}
