import { landmarkModels, screenTransform } from "../render/geometry.js";
import { places } from "../places/catalog.js";
import { clamp, frame, lerp, motion, rise, viewport } from "./viewport.js";
import { queueRedraw, resize, stopCamera } from "./navigation.js";
import { arrivalOverview, metU, metV, metropolitanOverview } from "../tiles/metropolis.js";
import { restoreView } from "../ui/explorer.js";
import { syncPlay } from "../mobility/animation.js";

const arrivalState = {
  arrivalFlight: undefined,
  destination: null,
  arrivalHaze: undefined,
};

function startCathedralArrival() {
  const [l, t, r, b] = landmarkModels.get("cathedral").axisBounds,
    p = places.cathedral;
  const dest = {
    x: (l + r) / 2,
    y: (t + b) / 2 - p.height * rise * 0.43,
    z: clamp(
      Math.min((viewport.width * 0.65) / (r - l + 25), (viewport.height * 0.59) / (b - t + p.height * rise)),
      1.55,
      3.35,
    ),
  };
  if (motion.matches) {
    viewport.camera = dest;
    queueRedraw();
    return;
  }
  const start = {
    x: metU + 245,
    y: metV - 520,
    z: clamp(Math.min(viewport.width / 14000, viewport.height / 9800), 0.03, 0.15),
  };
  let elapsedFlight = 0,
    last = 0;
  arrivalState.arrivalFlight = true;
  arrivalState.destination = dest;
  arrivalState.arrivalHaze = 0.73;
  viewport.camera = {
    ...start,
  };
  queueRedraw();
  const readySince = performance.now();
  function fly(now) {
    if (!arrivalState.arrivalFlight) return;
    if (!metropolitanOverview.naturalWidth && !arrivalOverview.naturalWidth && now - readySince < 4500) {
      viewport.moving = requestAnimationFrame(fly);
      return;
    }
    if (last) elapsedFlight += Math.min(120, now - last);
    last = now;
    const progress = motion.matches ? 1 : Math.min(1, elapsedFlight / 2900);
    const t = progress * progress * (3 - 2 * progress),
      pan = 1 - Math.pow(1 - t, 2.8);
    viewport.camera = {
      x: lerp(start.x, dest.x, pan),
      y: lerp(start.y, dest.y, pan),
      z: Math.exp(lerp(Math.log(start.z), Math.log(dest.z), t)),
    };
    arrivalState.arrivalHaze = 0.73 * Math.pow(1 - t, 3);
    viewport.fastTransit = t < 0.72;
    if (progress === 1) {
      arrivalState.arrivalFlight = false;
      viewport.moving = null;
      viewport.fastTransit = false;
      viewport.camera = dest;
    } else viewport.moving = requestAnimationFrame(fly);
    queueRedraw();
  }
  viewport.moving = requestAnimationFrame(fly);
}
function drawArrivalAir() {
  if (!arrivalState.arrivalFlight || arrivalState.arrivalHaze < 0.012) return;
  viewport.city.save();
  screenTransform(viewport.city);
  const size = Math.max(viewport.width, viewport.height);
  const mist = viewport.city.createRadialGradient(
    viewport.width * 0.47,
    viewport.height * 0.5,
    0,
    viewport.width * 0.43,
    viewport.height * 0.49,
    size * 0.72,
  );
  mist.addColorStop(0, "#eef2e6");
  mist.addColorStop(0.55, "#e2ebe7");
  mist.addColorStop(1, "#d0e0e8");
  viewport.city.globalAlpha = arrivalState.arrivalHaze * 0.59;
  viewport.city.fillStyle = mist;
  viewport.city.fillRect(0, 0, viewport.width, viewport.height);
  viewport.city.restore();
}

export function initArrivalState() {
  arrivalState.arrivalFlight = false;
  arrivalState.arrivalHaze = 0;
  for (const kind of ["pointerdown", "wheel", "keydown"]) {
    window.addEventListener(
      kind,
      () => {
        if (arrivalState.arrivalFlight) {
          stopCamera();
          queueRedraw();
        }
      },
      {
        capture: true,
        passive: true,
      },
    );
  }
  resize();
  if (location.hash) restoreView();
  else startCathedralArrival();
  new ResizeObserver(resize).observe(frame);
  syncPlay();
}

export { arrivalState, drawArrivalAir };
