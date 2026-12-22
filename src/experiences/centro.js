import { busLayer as g, scene, viewport, lerp, clamp } from "../core/viewport.js";
import { cameraPoint } from "../render/geometry.js";
import { tileState } from "../tiles/metropolis.js";
import { elapsed } from "../mobility/animation.js";
import { world, isEvent } from "./calendar.js";
import { box, dot, glow, stroke, shape, person, cart, local, planeScreen, tau, ease } from "./art.js";

// Calibrated against the full resolution Centro plate, in projected metres.
const windows = [
  [-373, 131, 3, 5],
  [-370, 133, 3, 5],
  [-367, 132, 2, 4],
  [-345, 151, 3, 5],
  [-340, 154, 3, 5],
  [-374, 141, 2, 6],
  [-371, 143, 2, 6],
  [-348, 159, 2, 6],
  [-345, 162, 2, 6],
  [-321, 135, 2, 4],
  [-318, 136, 2, 4],
  [-312, 136, 2, 4],
  [-308, 135, 2, 4],
  [-325, 159, 2, 6],
  [-318, 157, 2, 6],
  [-310, 154, 2, 6],
  [-302, 152, 2, 6],
  [-233, 160, 3, 4],
  [-239, 165, 2, 5],
  [-247, 160, 2, 5],
  [-254, 155, 2, 5],
];
const lamps = [
  [-286, 138],
  [-272, 129],
  [-258, 120],
  [-242, 110],
  [-228, 101],
  [-213, 91],
  [-176, 74],
  [-388, 176],
  [-402, 166],
  [-417, 156],
  [-361, 192],
  [-374, 184],
  [-350, 208],
  [-322, 222],
  [-295, 190],
  [-257, 190],
  [-205, 159],
  [-194, 148],
];
export function towerScreen(i, top = false) {
  const [u, v] = i === 0 ? [-373.5, 175.7] : [-343.5, 195.2];
  return planeScreen(u, v - (top ? 79 : 44));
}
export function towerAt(x, y) {
  if (viewport.camera.z < 1.35 || viewport.plate) return -1;
  for (const i of [0, 1]) {
    const [u, v] = towerScreen(i, true),
      z = viewport.camera.z;
    if (Math.abs(u - x) < Math.max(16, 8 * z) && y >= v - 4 && y < v + 65 * z) return i;
  }
  return -1;
}
export function cathedralAt(x, y) {
  const z = viewport.camera.z;
  if (z < 0.95) return false;
  const u = (x - viewport.width / 2) / z + viewport.camera.x,
    v = (y - viewport.height / 2) / z + viewport.camera.y;
  return (
    ((u + 313) / 15) ** 2 + ((v - 128) / 18) ** 2 < 1 ||
    (u > -380 && u < -290 && v > 138 - 0.43 * (u + 342) && v < 201 - Math.abs(u + 344) * 0.58)
  );
}
let formation;
function pigeons() {
  const paths = [
    "M115 29 C74 -24 8 4 7 82 C6 162 76 180 116 146 L116 86 L72 86",
    "M171 5 V160 H206 C302 160 303 5 206 5 Z",
    "M331 5 V160 H426",
  ];
  const birds = [];
  for (const d of paths) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    const length = path.getTotalLength(),
      n = Math.ceil(length / 12);
    for (let i = 0; i < n; i++)
      birds.push(path.getPointAtLength((i * length) / (n - Number(!d.endsWith("Z")))));
  }
  return birds;
}
export function drawRepique(event, t) {
  const {
    width: w,
    height: h,
    camera: { z },
  } = viewport;
  const [cx, cy] = cameraPoint(scene.landmarks.cathedral);
  if (z < 0.62 || cx < -w || cx > w * 2 || cy < -h || cy > 2 * h) return;
  const [x, y] = towerScreen(event.side);
  const done = event.count === 3;
  const age = t;
  for (let i = 0; i < 3; i++) {
    const f = (t - i * 0.15) / 1.3;
    if (f < 0 || f > 1) continue;
    const r = z * (3 + 65 * f);
    g.beginPath();
    g.ellipse(x, y, r, r * 0.62, -0.05, 0, tau);
    g.strokeStyle = "rgba(255,227,149," + 0.9 * (1 - f) ** 2 + ")";
    g.lineWidth = 3 - f * 2;
    g.stroke();
  }
  const [px, py] = cameraPoint(scene.streetLife.plaza);
  formation ??= pigeons();
  const span = Math.min(w * 0.47, h * 0.52, 116 * z),
    left = clamp(cx + z * 4, 8, w - span - 15),
    top = clamp(cy - 94 * z, 84, h * 0.55);
  const fade = 1 - ease((age - 9) / 2);
  if (done) {
    g.save();
    g.globalAlpha = fade * ease(t / 2);
    const shade = g.createRadialGradient(
      left + span / 2,
      top + span * 0.2,
      0,
      left + span / 2,
      top + span * 0.2,
      span * 0.73,
    );
    shade.addColorStop(0, "#091133cf");
    shade.addColorStop(1, "#09113300");
    g.fillStyle = shade;
    g.fillRect(left - span * 0.3, top - span * 0.6, span * 1.6, span * 1.6);
    g.restore();
  }
  const count = done ? formation.length : event.count * 17;
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + elapsed * 0.89,
      wait = (i % 11) * 0.035;
    const up = ease((t - wait) / 1.44),
      join = done ? ease((age - wait - 0.32) / 2) : 0,
      exit = ease((age - (done ? 7.7 : 4) - wait) / 2.2);
    const ox = lerp(px + Math.sin(i * 37) * 6 * z, cx + Math.cos(a) * z * (40 + (i % 60)), up);
    const oy =
      lerp(py + Math.cos(i * 21) * 4 * z, cy + Math.sin(a) * z * 24 - z * (48 + (i % 31)), up) -
      Math.sin(up * Math.PI) * 18 * z;
    const u = lerp(ox, left + (formation[i].x / 430) * span + Math.sin(a * 3), join) - exit * w;
    const v = lerp(oy, top + (formation[i].y / 430) * span + Math.cos(2 * a), join) - exit * h * 0.35;
    const size = lerp(Math.min(6, z * 1.5), span / 64, join),
      flap = Math.sin(elapsed * (16 + (i % 6)) + i) * size * 0.68;
    if (join > 0.5) glow(u, v, size * 2.3, "#ffca63", 0.42);
    g.beginPath();
    g.moveTo(u - size, v + flap);
    g.quadraticCurveTo(u - size * 0.4, v - size * 0.38, u, v);
    g.quadraticCurveTo(u + size * 0.4, v - size * 0.38, u + size, v + flap);
    g.strokeStyle = world.night > 0.3 || i % 3 ? "#fff6cf" : "#514c49";
    g.lineWidth = Math.max(1.2, size * 0.32);
    g.stroke();
  }
}
export function lightCity() {
  const z = viewport.camera.z,
    night = world.night;
  if (night < 0.08 || z < 0.38) return;
  g.save();
  g.globalAlpha = night;
  if (!viewport.plate) {
    for (const [u, v, w, h] of windows) {
      const [x, y] = planeScreen(u, v);
      if (x < -60 || x > viewport.width + 60 || y < -60 || y > viewport.height + 60) continue;
      glow(x, y, 8 * z, "#ff9f45", 0.33);
      const r = w * z * 0.36;
      g.beginPath();
      g.roundRect(x - r, y - h * z * 0.36, 2 * r, h * z * 0.78, [r, r, 0, 0]);
      g.fillStyle = "#f7c775";
      g.fill();
      stroke(x, y - h * z * 0.32, x, y + h * z * 0.4, "#663b2f99", 0.18 * z);
      stroke(x - r, y, x + r, y, "#663b2f80", 0.2 * z);
    }
    for (const [u, v] of lamps) {
      const [x, y] = planeScreen(u, v);
      glow(x, y, z * 7, "#ffb450", 0.68);
      dot(x, y, 0.46 * z, "#fff3bf");
    }
    for (const v of tileState.movingHits) {
      const [dx, dy] = [Math.cos(v.angle), Math.sin(v.angle)];
      const [x, y] = cameraPoint([v.p[0] + 3 * dx, v.p[1] + 3 * dy], v.lift + 0.8);
      glow(x, y, 3 * z, "#ffdea0", 0.52);
      dot(x, y, 0.32 * z, "#fff2b4");
      if (v.kind === "calandria" && isEvent("navidad"))
        for (let i = 0; i < 6; i++) {
          const xx = v.x + (i - 2.5) * z,
            yy = v.y - 3 * z;
          glow(xx, yy, 1.7 * z, i % 2 ? "#ff5528" : "#68ffbd", 0.95);
        }
    }
  }
  g.restore();
}
export function drawCentro() {
  const z = viewport.camera.z;
  if (viewport.plate || z < 0.5) return;
  const [x, y] = cameraPoint(scene.streetLife.plaza);
  if (x < -160 * z || x > viewport.width + 160 * z || y < -140 * z || y > viewport.height + 140 * z) return;
  const t = elapsed;
  if (isEvent("navidad"))
    local(x, y, z, () => {
      box(-1, -5, 2, 5, "#794a2a");
      dot(0, 0, 9, "#392b293f", 3);
      for (let i = 0; i < 5; i++) {
        const yy = -3 - 3.65 * i,
          r = 8 - i * 1.22;
        shape([-r, yy, 0, yy - 8, r, yy], i % 2 ? "#145642" : "#247454");
        for (let j = 0; j < 8; j++) {
          const xx = r * (j / 4 - 0.89),
            dy = yy - 0.45 - (xx / r) ** 2 * 1.22;
          dot(xx, dy, 0.35, j % 2 ? "#f9cd68" : "#ff7351");
          glow(xx, dy, 1.48, "#ffc14b", 0.65 + 0.3 * Math.sin(t * 3 + j));
        }
      }
      glow(0, -26, 6);
      for (let a = 0; a < Math.PI; a += Math.PI / 4)
        stroke(
          2.1 * Math.cos(a),
          -26 + 2.1 * Math.sin(a),
          -2.1 * Math.cos(a),
          -26 - 2.1 * Math.sin(a),
          "#ffed94",
          0.6,
        );
    });
  if (isEvent("madrugada"))
    local(x, y, z, () => {
      cart(-3, 3, "#c83327", t);
      glow(-3, -2, 9, "#ffb848", 0.5);
      for (let i = 0; i < 4; i++) person(-7 + i * 2, 5 + Math.sin(i), i, 0, 1.4);
      person(9 - Math.sin(t / 5) * 8, -8, 1, t, 1.5);
      dot(8, -4, 0.5, t % 2 < 1 ? "#ffbd26" : "#674824");
      stroke(8, -3.4, 8, 0, "#514441", 0.24);
    });
  if (isEvent("jacarandas")) {
    const trees = [
      [-377, 159],
      [-408, 139],
      [-386, 190],
      [-333, 211],
      [-351, 217],
      [-319, 213],
      [-299, 195],
      [-272, 185],
      [-319, 229],
    ];
    for (const [i, [u, v]] of trees.entries()) {
      const [a, b] = planeScreen(u, v);
      for (let j = 0; j < 20; j++)
        dot(
          a + Math.sin(j * 12) * z * (j % 5),
          b + Math.cos(j * 7) * z * 3,
          z * 1.25,
          ["#7950ad9a", "#ae79dfb5", "#cf9aea9d"][j % 3],
        );
      const gust = tileState.movingHits.some(
        (c) => c.kind === "calandria" && Math.hypot(a - c.x, b - c.y) < 42 * z,
      );
      for (let j = 0; j < 12; j++) {
        const s = (t * 0.3 + j * 0.41 + i) % 1;
        dot(
          a + (Math.sin(j * 3 + t) * 4 + s * (gust ? 26 : 7)) * z,
          b + (s * 12 - Math.sin(s * Math.PI) * (gust ? 10 : 2)) * z,
          z * 0.38,
          "#ce92f5",
          z * 0.23,
        );
      }
    }
  }
}
