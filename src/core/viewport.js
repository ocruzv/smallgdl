import { plane, cosine, sine, tilt, rise } from "./projection.js";

const viewport = {
  cityCanvas: undefined,
  city: undefined,
  baking: false,
  illustrated: true,
  plate: null,
  width: undefined,
  height: undefined,
  dpr: undefined,
  actorDpr: undefined,
  camera: undefined,
  home: undefined,
  zoomMin: undefined,
  selected: undefined,
  moving: undefined,
  fastTransit: undefined,
  staticFrame: undefined,
};

let scene;
let frame;
let mapInput;
let busCanvas;
let tip;
let busLayer;
let motion;

const zoomMax = 7.8;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const lerp = (a, b, t) => a + (b - a) * t;
const length = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

export function initViewport(sceneData) {
  scene = sceneData;
  frame = document.querySelector(".scene");
  mapInput = document.querySelector("#map-input");
  viewport.cityCanvas = document.querySelector("#city");
  busCanvas = document.querySelector("#vehicles");
  tip = document.querySelector("#map-tip");
  viewport.city = viewport.cityCanvas.getContext("2d");
  busLayer = busCanvas.getContext("2d");
  motion = matchMedia("(prefers-reduced-motion: reduce)");
  viewport.width = 0;
  viewport.height = 0;
  viewport.dpr = 1;
  viewport.actorDpr = 1;
  viewport.camera = {
    x: 0,
    y: 0,
    z: 1,
  };
  viewport.home = viewport.camera;
  viewport.zoomMin = 0.25;
  viewport.selected = null;
  viewport.moving = null;
  viewport.fastTransit = false;
  viewport.staticFrame = 0;
}

export {
  busCanvas,
  busLayer,
  clamp,
  cosine,
  frame,
  length,
  lerp,
  mapInput,
  motion,
  plane,
  rise,
  scene,
  sine,
  tilt,
  tip,
  viewport,
  zoomMax,
};
