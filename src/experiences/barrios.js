import { busLayer as g, viewport } from "../core/viewport.js";
import { box, dot, stroke, person, local, cart, steam, dog, ease, shape } from "./art.js";
import { elapsed } from "../mobility/animation.js";
import { world, isEvent } from "./calendar.js";

export function drawBarrio(key, event, age) {
  const t = elapsed,
    active = event?.id,
    wait = event?.option ?? 0;
  if (key === "nueve-esquinas") {
    const table = [
      [-5, 24],
      [49, 10],
    ];
    for (const [x, y] of table) {
      steam(x, y, t);
      for (let i = 0; i < 3; i++) person(x + i * 3.4 - 3, y + 4 - i * 0.55, i + 1, 0, 1.62);
    }
    if (active === "birria" || active === "perro" || !event) dog(-2, 30, t, 1.85);
    if (active === "tejuino") {
      const a = t * 0.25;
      const x = 18 + 15 * Math.cos(a) + 8 * Math.sin(a),
        y = 14 + 13 * Math.sin(a) - 5 * Math.cos(a);
      cart(x, y, "#367b73", t);
      person(x - 3.8, y, 3, t, 1.6);
    }
  }
  if (key === "santa-tere") {
    const open =
      active === "mercado"
        ? 0.08 + 0.92 * ease(age / 2)
        : world.minutes >= 360 && world.minutes < 1080
          ? 1
          : 0.11;
    for (let i = 0; i < 5; i++) {
      const x = -55 + i * 10.35,
        y = -6 + i * 6.78;
      const dy = 4 * open;
      g.save();
      g.globalAlpha = 0.82;
      shape(
        [x, y, x + 10, y + 6.6, x + 10 - dy, y + 6.6 + dy, x - dy, y + dy],
        ["#448a74", "#f7b141", "#dc5446", "#699662", "#e88046"][i],
      );
      for (let j = 0; j < 5; j++)
        stroke(x + j * 2, y + j * 1.32, x + j * 2 - dy, y + j * 1.32 + dy, "#fff3bf9a", 0.66);
      stroke(x - dy, y + dy, x + 10 - dy, y + 6.6 + dy, "#7e371677", 0.57);
      g.restore();
    }
    const a = (t % 22) / 22,
      b = a < 0.5 ? a * 2 : 2 - 2 * a;
    const x = -55 + 32 * b,
      y = 18 + 22 * b;
    person(x, y, 2, t, 2.48);
    box(x - 1.73, y - 3.19, 3.64, 1.99, "#985027");
    for (let j = 0; j < 5; j++) dot(x - 1.4 + j * 0.7, y - 3.19, 0.48, j % 2 ? "#f48e32" : "#86ad58");
    if (active === "torta") {
      cart(-20, 40, "#c53c32", t);
      person(-25, 40, 4, t, 2);
      // A little enamel plate, with the quantity of salsa chosen at the stand.
      local(-20, 24, 1 / viewport.camera.z, () => {
        dot(0, 0, 39, "#4834208c", 19);
        dot(0, -3, 37, "#fcf3d4", 19);
        dot(0, -3, 34, "#327c77", 17);
        dot(0, -3, 32, "#fff5d7", 15);
        dot(0, -4, 13 + wait * 6, "#c63c17", 6 + wait * 2);
        dot(0, -5, 23, "#8e361c", 10);
        dot(0, -9, 23, "#d59642", 10);
        for (let j = -2; j <= 2; j++) stroke(j * 7 - 2, -8, j * 7 + 2, -13, "#ffe5a8", 2);
        for (let j = 0; j < wait * 4; j++) dot(-18 + j * 3, -6 + Math.sin(j) * 2, 5, "#cf3719d9", 3);
        for (let j = 0; j < 4; j++) stroke(j * 6 - 10, -13, j * 6 - 7, -7, "#fbd1d7", 1.6);
        dot(24, 1, 4, "#81ad44");
      });
    }
  }
  if (key === "chapalita" && isEvent("pintores")) {
    // Easels sit alongside the paths in the illustration, between the trees.
    const easels = [
      [-45, 11],
      [-29, -4],
      [-7, -10],
      [2, 8],
      [14, 6],
      [31, 12],
      [-10, 20],
      [-17, 27],
    ];
    for (const [j, [x, y]] of easels.entries()) {
      local(x, y, 1.18, () => {
        dot(0, 0, 2.5, "#45302955", 0.85);
        stroke(-1.9, 0, 0, -6, "#754831", 0.43);
        stroke(1.8, 0, 0, -6, "#754831", 0.43);
        g.save();
        g.transform(1, 0.22 * (j % 2 ? 1 : -1), 0, 1, 0, 0);
        box(-2.16, -5.45, 4.32, 3.42, "#9f662f");
        box(-2, -5.3, 4, 3.1, "#fff0c5");
        box(-1.83, -5.14, 3.66, 1.54, j % 3 ? "#88b5bd" : "#ecac7a");
        dot(-1 + (j % 3), -4.55, 0.4, "#ffda77");
        shape(
          [-1.81, -3.59, -0.72, -4.28, 0.12, -3.55, 0.82, -3.81, 1.81, -3.4, 1.81, -2.45, -1.81, -2.45],
          j % 2 ? "#79905d" : "#8d736d",
        );
        g.restore();
        person(2.8, 0.5, j, t * 0.24, 1.7);
        stroke(2.8, -1.61, 1.36, -2.87 + 0.64 * Math.sin(t * 2 + j), "#874629", 0.24);
      });
    }
  }
  if (active === "perro" && key !== "nueve-esquinas")
    dog(key === "santa-tere" ? -20 : 0, key === "santa-tere" ? 40 : 13, t, 2.35);
}
