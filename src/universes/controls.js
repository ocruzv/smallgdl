import { dist, clamp } from "./model.js";
import { inversePlane } from "../core/projection.js";

export function controls(el, cam, view, state, signal, { tap, move, release, bark }) {
  const pointers = new Map();
  let start,
    drag = false,
    sign = 0,
    swings = 0,
    lastSwing = 0;
  const midpoint = () => {
    const [a, b] = pointers.values();
    return b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, dist(a, b)] : [...a, 0];
  };
  function constrain() {
    cam.z = clamp(cam.z, Math.min(10, Math.max(1.25, view.w / 880, view.h / 625)), 10);
    const d = Math.hypot(...inversePlane(cam.x, cam.y));
    const limit = state.id === "infinita" ? 9e7 : 9760;
    if (d > limit) {
      cam.x *= limit / d;
      cam.y *= limit / d;
    }
  }
  function zoom(factor, x = view.w / 2, y = view.h / 2) {
    const old = cam.z;
    cam.z *= factor;
    constrain();
    cam.x += (x - view.w / 2) * (1 / old - 1 / cam.z);
    cam.y += (y - view.h / 2) * (1 / old - 1 / cam.z);
    constrain();
    move(true);
  }
  el.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0 || pointers.size === 2) return;
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      drag = pointers.size > 1;
      start = midpoint();
    },
    { signal },
  );
  el.addEventListener(
    "pointermove",
    (e) => {
      if (!pointers.has(e.pointerId)) return;
      const old = midpoint();
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      const [x, y, gap] = midpoint();
      if (!drag && dist(start, [x, y]) < 4) return;
      const [ax, ay] = drag ? old : start;
      drag = true;
      cam.x -= (x - ax) / cam.z;
      cam.y -= (y - ay) / cam.z;
      if (old[2] > 5 && gap > 5) zoom(gap / old[2], x, y);
      if (Math.abs(x - ax) > 6 && Math.sign(x - ax) !== sign) {
        const now = performance.now();
        sign = Math.sign(x - ax);
        swings = now - lastSwing < 380 ? swings + 1 : 1;
        lastSwing = now;
        if (swings === 5) {
          bark();
          swings = 0;
        }
      }
      constrain();
      move(false);
    },
    { signal },
  );
  function end(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (!pointers.size) {
      if (e.type === "pointerup" && !drag && dist(start, [e.clientX, e.clientY]) < 6)
        tap([cam.x + (e.clientX - view.w / 2) / cam.z, cam.y + (e.clientY - view.h / 2) / cam.z]);
      release();
    }
  }
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    el.addEventListener(event, end, { signal });
  el.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 15 : 1), -150, 150) * 0.0026), e.clientX, e.clientY);
    },
    { passive: false, signal },
  );
  el.addEventListener(
    "keydown",
    (e) => {
      const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (delta) {
        e.preventDefault();
        cam.x += (delta[0] * 46) / cam.z;
        cam.y += (delta[1] * 46) / cam.z;
        constrain();
        move(false);
      } else if (e.key === "+" || e.key === "=") zoom(1.3);
      else if (e.key === "-") zoom(1 / 1.3);
    },
    { signal },
  );
  return { zoom, constrain };
}
