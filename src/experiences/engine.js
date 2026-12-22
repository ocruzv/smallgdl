import { busLayer as g, viewport, scene, plane } from "../core/viewport.js";
import { places } from "../places/catalog.js";
import { metro, metPictures } from "../tiles/metropolis.js";
import { elapsed } from "../mobility/animation.js";
import { cameraPoint } from "../render/geometry.js";
import { fountain, floodedApproaches } from "./water.js";
import { matuteCentre } from "../render/crossings.js";
import { drawCentro, drawRepique } from "./centro.js";
import { drawBarrio } from "./barrios.js";
import { fiesta, trafficJam, ride, morse } from "./fiestas.js";
import { world, isEvent } from "./calendar.js";
import { stories } from "./catalog.js";
import { local, planeScreen, dot, box, glow, stroke, tau, shape } from "./art.js";

export function middle([x, y, w, h]) {
  return [x + w / 2, y + h / 2];
}
export function flyingSaucer(t) {
  const [x, y] = plane(places["cerro-del-cuatro"].point, 128);
  return planeScreen(x + 112 * Math.cos(t * 0.64), y + 28 * Math.sin(t * 1.28));
}
function saucer(t) {
  const [x, y] = flyingSaucer(t);
  local(x, y, 1, () => {
    glow(0, 0, 58, "#85fddb", 0.52);
    shape([-9, 3, 9, 3, 33, 89, -33, 89], "#b1ffe12d");
    dot(0, 1, 26, "#233744", 9);
    dot(0, -2, 26, "#8db5ae", 8);
    dot(0, -6, 13, "#366973", 10);
    dot(-3, -9, 8, "#8efddd", 5);
    for (let i = 0; i < 12; i++) {
      const a = t * 2 + (i * tau) / 12;
      const u = 21 * Math.cos(a),
        v = 1 + 6 * Math.sin(a);
      if (v < 0) continue;
      dot(u, v, 1.8, "#f9ffb8");
      glow(u, v, 5, "#9affbd");
    }
  });
}
function cableCar(t) {
  const z = viewport.camera.z;
  const u = 95 * Math.sin(t * 0.17);
  local(...cameraPoint([matuteCentre[0] + 0.868 * u, matuteCentre[1] - 0.496 * u], 7), z, () => {
    g.rotate(-0.15);
    for (const dx of [-3.4, 3.4]) dot(dx, 0, 0.86, "#32262a");
    box(-6, -5.5, 12, 5, "#ab3827");
    box(-6, -5.6, 12, 3.3, "#f5cb80");
    for (let i = 0; i < 6; i++) box(-5.7 + i * 1.95, -5.1, 1.55, 2.51, "#303f40");
    box(-6.5, -6, 13, 0.65, "#563328");
    box(-4, -6.6, 8, 0.7, "#8f5034");
    stroke(-0.6, -6.6, 4, -10, "#4a3023", 0.2);
    dot(5.4, -1.3, 0.46, "#fff4b3");
    glow(5.4, -1.3, 1.7);
  });
}
function carriage(t, key) {
  const sprite = metPictures["calandria-frente"];
  if (!sprite.naturalWidth) return;
  const [u, v, slope] =
    key === "chapalita" ? [55, 22, -1.3] : key === "santa-tere" ? [-16, 43, 0.54] : [11, 25, 0.85];
  const x = 8 * Math.sin(t * 0.4),
    w = 14;
  const h = (w * sprite.naturalHeight) / sprite.naturalWidth;
  g.drawImage(sprite, u + x - w / 2, v + x * slope - h, w, h);
}

const localScenes = ["festejo", "estampida", "ola", "partido", "tianguis", "romeria", "fil", "jirafa"];
export function drawExperiences() {
  const { event } = world,
    age = event ? elapsed - event.start : elapsed;
  const {
    camera: { z },
    width,
    height,
  } = viewport;
  if (viewport.fastTransit || z < 0.38) return;
  const key =
    viewport.plate || (viewport.illustrated && places[viewport.selected]?.neighborhood && viewport.selected);
  if (key) {
    const rect = scene.neighborhoods[key].rect;
    if (Math.min((rect[2] * z) / width, (rect[3] * z) / height) > 0.85 && metPictures[key].naturalWidth) {
      local(...planeScreen(...middle(rect)), z, () => {
        drawBarrio(key, event, age);
        if (event?.id === "paseo") carriage(age, key);
      });
    }
    if (viewport.plate) return;
  }
  drawCentro();
  fountain(elapsed);
  ride();
  if (event?.id === "campanas" && age < 11) drawRepique(event, age);
  for (const id of localScenes) {
    if (!isEvent(id)) continue;
    const place = stories[id][0];
    const [x, y] =
      id === "ola" || id === "partido"
        ? planeScreen(...middle(metro.plates[place]))
        : cameraPoint(id === "tianguis" ? [-1335, -191] : places[place].point);
    if (x < -220 * z || y < -220 * z || x > width + 220 * z || y > height + 220 * z) continue;
    local(x, y, z, () => fiesta(id, age, event?.count || 1));
  }
  switch (event?.id) {
    case "prisa":
      trafficJam(age, event.count);
      break;
    case "antenas":
      morse(age);
      break;
    case "ovni":
      saucer(age);
      break;
    case "tormenta":
      floodedApproaches(age);
      break;
    case "sf":
      cableCar(age);
      break;
  }
}
