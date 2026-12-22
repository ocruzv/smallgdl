import { busCanvas, frame, viewport, tip, plane, scene, clamp, zoomMax } from "../core/viewport.js";
import { focusPlace, glide, queueRedraw, showTip, updateSelection } from "../core/navigation.js";
import { cameraPoint } from "../render/geometry.js";
import { places } from "../places/catalog.js";
import { clockState, elapsed } from "../mobility/animation.js";
import { transitState } from "../mobility/transit.js";
import { asClock, world, setHour, updateTime, readNumber } from "../experiences/calendar.js";
import { stories, placesWithStories } from "../experiences/catalog.js";
import { bell, toggleSound } from "../experiences/soundscape.js";
import { towerScreen, towerAt, cathedralAt } from "../experiences/centro.js";
import { middle, flyingSaucer } from "../experiences/engine.js";
import { planeScreen } from "../experiences/art.js";
import { closePanel, enterCity, stopTour } from "./explorer.js";

const byId = (id) => document.getElementById(id);
const walks = ["nueve-esquinas", "santa-tere", "chapalita"];
const occasions = {
  via: "Domingo en bici",
  tianguis: "Tianguis",
  pintores: "Arte en Chapalita",
  jacarandas: "Jacarandas",
  romeria: "Romería",
  fil: "FIL",
  navidad: "Navidad",
  madrugada: "De madrugada",
  tormenta: "Tormenta",
};
const hints = [
  "Toca tres veces las torres de Catedral. Escucha cómo cambia el tono.",
  "Busca «torta ahogada». Elige con cuidado la cantidad de salsa.",
  "Un perrito espera en Las Nueve Esquinas. Se llama Birote.",
  "¿A dónde vamos? Prueba escribir «quién sabe» en el buscador.",
  "La Minerva está esperando a la afición. Dale tres toques.",
  "Hay un vuelo que no aparece en el radar. Busca «ovni».",
  "Prueba buscar el año de la fundación de Guadalajara.",
  "El Matute tiene un amigo en California. Busca «Small SF».",
  "Prueba buscar «ya merito llego».",
  "¿Se te antoja un tejuino? Pídelo en el buscador.",
];
const cards = new Map();
const prefix = "smallgdl.postal.1.";
let timer;
function action(parent, text, onclick) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  b.onclick = onclick;
  parent.append(b);
  return b;
}
function nav() {
  const n = document.createElement("div");
  n.className = "corredor-nav";
  tip.append(n);
  return n;
}
function openCard(event) {
  const { id, count, option, side } = event;
  playStory(id, { count, option, side });
}
function displayAlbum() {
  byId("card-count").textContent = cards.size + " / " + Object.keys(stories).length;
  byId("play-clue").textContent =
    cards.size === Object.keys(stories).length
      ? "¡Álbum completo! Toca una postal para volver a ese rincón."
      : hints[cards.size % hints.length];
  if (!byId("album").open) return;
  const holder = byId("cards");
  holder.replaceChildren();
  for (const [id, { photo, event }] of cards) {
    const b = action(holder, stories[id][1], () => openCard(event));
    if (photo?.startsWith("data:image/jpeg;base64,")) {
      const img = document.createElement("img");
      img.alt = "";
      img.src = photo;
      b.prepend(img);
    }
  }
}
function saveCard(event) {
  const { id, count } = event;
  if (world.event !== event) return;
  if (viewport.moving || viewport.staticFrame) {
    timer = setTimeout(() => saveCard(event), 180);
    return;
  }
  const prev = cards.get(id);
  if (prev && prev.event.count >= count && prev.event.option === event.option) return;
  let photo = "";
  try {
    const c = document.createElement("canvas");
    c.width = 320;
    c.height = 200;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    if (id === "grabado") ctx.filter = "grayscale(1) contrast(1.46) sepia(.84)";
    for (const layer of [viewport.cityCanvas, busCanvas]) {
      const w = Math.min(layer.width, layer.height * 1.6),
        h = w / 1.6;
      ctx.drawImage(layer, (layer.width - w) / 2, (layer.height - h) / 2, w, h, 0, 0, 320, 200);
    }
    photo = c.toDataURL("image/jpeg", 0.76);
  } catch {
    /* The album can also run in a restricted local file. */
  }
  const card = { photo, event };
  cards.set(id, card);
  let saved = true;
  try {
    localStorage.setItem(prefix + id, JSON.stringify(card));
  } catch {
    saved = false;
  }
  displayAlbum();
  if (byId("stamp") && !byId("stamp").textContent)
    byId("stamp").textContent = saved ? "Postal guardada en Guiños" : "Postal guardada en esta sesión";
}

function controls() {
  updateTime();
  byId("city-time").value = asClock(world.minutes);
  byId("city-hour").value = world.minutes;
  byId("city-hour").setAttribute("aria-valuetext", asClock(world.minutes));
  byId("sky-choice").value = world.mode;
  byId("art-layer").setAttribute("aria-pressed", String(viewport.illustrated));
}
export function clearStory() {
  if (!world.event) return;
  clearTimeout(timer);
  world.event = null;
  frame.classList.remove("engraving");
  queueRedraw();
}
export function addPlaceActions(key) {
  const id = placesWithStories.get(key);
  if (!id) return;
  const n = nav();
  action(n, stories[id][2], () => playStory(id));
  if (key === "matute-remus") action(n, "Tengo prisa", () => playStory("prisa"));
  if (key === "nueve-esquinas") action(n, "¡Tejuino!", () => playStory("tejuino"));
  if (key === "santa-tere") action(n, "Pedir una torta", () => playStory("torta"));
  if (key === "parque-revolucion") action(n, "Domingo en bici", () => playStory("via"));
}
function frameStory(id, key) {
  const w = viewport.width,
    h = viewport.height;
  const [x, y] = plane(places[key].point);
  let target;
  function go(u, v, z) {
    target = { x: u, y: v, z: clamp(z, viewport.zoomMin, zoomMax) };
  }
  if (places[key].neighborhood) {
    const rect = places[key].rect;
    const [u, v] = middle(rect);
    const zoom = Math.max(w / rect[2], h / rect[3]) * 1.36;
    const offsets = { torta: [-20, 29], mercado: [-32, 21], birria: [-3, 21], tejuino: [18, 12] };
    if (id === "paseo" && key === "chapalita") offsets.paseo = [46, 14];
    if (id === "perro") offsets.perro = [offsets.birria, offsets.mercado, [0, 0]][walks.indexOf(key)];
    const [dx, dy] = offsets[id] ?? [0, 0];
    const fit = Math.max(w / (0.82 * rect[2] - 2 * Math.abs(dx)), h / (0.82 * rect[3] - 2 * Math.abs(dy)));
    go(u + dx, v + dy, Math.max(fit, zoom, Math.min(w / 126, 5.5)));
  }
  if (["navidad", "madrugada"].includes(id)) {
    const [u, v] = plane(scene.streetLife.plaza);
    go(u, v - 8, Math.min(w / 84, 6));
  }
  if (["via", "tianguis"].includes(id)) go(...plane([-1335, -212]), Math.min(w / 121, 4.8));
  if (key === "matute-remus") go(x, y - (id === "prisa" ? 56 : 16), Math.min(w / 175, 4.2));
  if (key === "cerro-del-cuatro") go(x, y - 69, Math.min(w / 328, 1.36));
  if (id === "jirafa") go(x + 27, y - 5, Math.min(w / 123, 3.8));
  if (id === "romeria") go(x + 18, y - 12, Math.min(w / 122, 5.4));
  if (id === "fil") go(x - 25, y + 89, Math.min(w / 178, 3.6));
  if (id === "estampida") go(x + 36, y - 16, Math.min(w / 138, h / 152, 6));
  if (id === "festejo") go(x, y, Math.min(w / 126, h / 116, 5.6));
  if (id === "campanas") go(-329, 141, Math.min(w / 141, h / 158, 4.25));
  if (target) {
    enterCity();
    updateSelection(key);
    glide(target);
  } else focusPlace(key);
}
function description(e) {
  const { id, count, option } = e;
  switch (id) {
    case "campanas":
      return [
        "Las palomas levantan el vuelo. Prueba la otra torre.",
        "Anochece en la plaza. Falta un toque…",
        "¡GDL! Las palomas también saben escribir.",
      ][count - 1];
    case "festejo":
      return [
        "Ya llegó la primera porra. Toca dos veces más.",
        "Falta una porra. ¡Otra vez!",
        "¡Campeones! La Minerva levanta su lanza.",
      ][count - 1];
    case "prisa":
      return ["Llego en cinco minutos. ¡El camión va en cámara lenta!", "Cinco minutos más. Ya casi.", "Mejor nos vemos mañana."][count - 1];
    case "puente":
      return "Tirantes en " + ["coral", "turquesa", "violeta", "dorado"][option] + ". Prueba otro color.";
    case "torta":
      return [
        "¿Cuánta salsa le ponemos?",
        "Poquita. Todavía se ve el birote.",
        "Ahogada, como debe ser.",
        "Dijiste sin chile. El señor entendió «sí, échale».",
      ][option];
    case "perro":
      return [
        "Birote se robó un taco. Va rumbo a Santa Tere.",
        "¡Ahí va! Ahora quiere ver a los pintores.",
        "Encontró un boleto de tranvía. ¿En Guadalajara?",
      ][count - 1];
    case "ovni":
      if (option) return "Origen desconocido · Destino Tonalá · Vuelo imaginario, fuera del registro ADS-B.";
      break;
    case "jirafa":
      if (count > 1) return "¡Se salió! Si preguntan, tú no viste nada.";
      break;
    case "paseo":
      return "La calandria eligió " + places[walks[option]].name + ". ¿Otra vuelta?";
  }
  return stories[id][3];
}
function present(e) {
  const { id, option, count } = e;
  showTip(stories[id][1], description(e));
  const n = nav();
  const again = () => playStory(id, { stay: true });
  if (id === "torta") {
    ["Poquita", "Ahogada", "Sin chile"].forEach((s, i) =>
      action(n, s, () => playStory(id, { option: i + 1, stay: true })).setAttribute(
        "aria-pressed",
        String(option === i + 1),
      ),
    );
  } else if (id === "campanas") {
    for (const i of [0, 1]) action(n, i ? "Aguda" : "Grave", () => playStory(id, { side: i, stay: true }));
  } else if (id === "perro")
    action(n, count === 3 ? "Usar el boleto" : "Seguir a Birote", () =>
      playStory(count === 3 ? "sf" : "perro"),
    );
  else if (id === "birria") action(n, "Darle un taco a Birote", () => playStory("perro"));
  else if (id === "ovni" && !option)
    action(n, "Identificar", () => playStory(id, { stay: true, option: 1, age: elapsed - e.start }));
  else if (id === "paseo")
    action(n, "Otra vuelta", () =>
      playStory(id, { option: (option + 1 + Math.floor(Math.random() * 2)) % 3 }),
    );
  else if (id === "jirafa")
    action(n, count === 1 ? "Dejarla salir" : "De regreso", () =>
      playStory(id, { stay: true, count: count === 1 ? 2 : 1 }),
    );
  else if (id === "tejuino")
    action(n, "Acercarme", () => {
      const [u, v] = middle(scene.neighborhoods["nueve-esquinas"].rect);
      glide({ x: u + 18, y: v + 12, z: zoomMax });
    });
  else if (["prisa", "festejo", "puente", "ola", "partido", "estampida", "mercado"].includes(id))
    action(n, stories[id][2], again);
  action(n, "Compartir", () => byId("share-view").click());
  const stamp = document.createElement("span");
  stamp.id = "stamp";
  stamp.className = "stamp";
  stamp.role = "status";
  tip.append(stamp);
}
function bounded(n, max, fallback = 0) {
  return Number.isInteger(n) && n >= 0 && n <= max ? n : fallback;
}
let chimes = "";
export function playStory(id, options = {}) {
  if (!Object.hasOwn(stories, id)) return;
  closePanel();
  stopTour();
  const old = world.event?.id === id ? world.event : null;
  const count = bounded(options.count, 3) || ((old?.count || 0) % 3) + 1;
  const option = bounded(
    options.option,
    id === "paseo" ? 2 : 3,
    id === "paseo" ? Math.floor(Math.random() * 3) : id === "puente" && old ? (old.option + 1) % 4 : 0,
  );
  const key = id === "perro" ? walks[count - 1] : id === "paseo" ? walks[option] : stories[id][0];
  const side = bounded(options.side, 1, old?.side === 0 ? 1 : 0);
  const age = Number.isFinite(options.age) ? options.age : clockState.playing ? 0 : 3.8;
  clearStory();
  if (places[key].neighborhood) viewport.illustrated = true;
  if (!options.stay) {
    frameStory(id, key);
  } else if (viewport.selected !== key) updateSelection(key);
  const event = { id, start: elapsed - age, count, option, side };
  world.event = event;
  frame.classList.toggle("engraving", id === "grabado");
  if (id === "campanas") {
    bell(side);
    chimes = options.stay ? (chimes + side).slice(-4) : "";
    if (chimes === "0110") {
      chimes = "";
      document.dispatchEvent(new Event("campanada"));
    }
  } else chimes = "";
  present(event);
  controls();
  queueRedraw();
  timer = setTimeout(
    () => saveCard(event),
    clockState.playing && id === "campanas" && count === 3 ? 3050 : 1200,
  );
}
export function positionBells() {
  const group = byId("belfries");
  const { camera, selected, plate, fastTransit, width, height } = viewport;
  group.hidden = !!(
    plate ||
    fastTransit ||
    camera.z < 1.48 ||
    transitState.networkWide ||
    byId("labels").hidden ||
    (selected && selected !== "cathedral") ||
    (world.event && world.event.id !== "campanas")
  );
  if (group.hidden) return;
  for (const [i, b] of [...group.children].entries()) {
    const [x, y] = towerScreen(i, true);
    b.hidden = x < 18 || x > width - 18 || y < 49 || y > height - 16;
    b.style.left = x + "px";
    b.style.top = y - 18 + "px";
  }
}
export function interact(x, y) {
  if (transitState.networkWide) return false;
  const near = ([u, v], r) => Math.hypot(u - x, v - y) < r;
  const e = world.event,
    z = viewport.camera.z;
  if (e?.id === "ovni" && near(flyingSaucer(elapsed - e.start), 38)) {
    playStory("ovni", { option: 1, stay: true, age: elapsed - e.start });
    return true;
  }
  if (viewport.plate) {
    const key = viewport.plate;
    const [u, v] = middle(scene.neighborhoods[key].rect);
    if (
      e?.id === "perro" &&
      near(
        planeScreen(
          u + (key === "santa-tere" ? -20 : 0),
          v + (key === "nueve-esquinas" ? 27 : key === "santa-tere" ? 37 : 10),
        ),
        32,
      )
    ) {
      playStory(e.count === 3 ? "sf" : "perro");
      return true;
    }
    if (key === "nueve-esquinas" && near(planeScreen(u - 2, v + 28), 33)) {
      playStory("perro");
      return true;
    }
    if (near(planeScreen(u, v), 58 * z) && placesWithStories.has(key)) {
      playStory(placesWithStories.get(key));
      return true;
    }
    return false;
  }
  const side = towerAt(x, y);
  if (side !== -1) {
    playStory("campanas", { side, stay: true });
    return true;
  }
  if (cathedralAt(x, y)) {
    focusPlace("cathedral");
    return true;
  }
  if (z < 0.68) return false;
  for (const [key, r] of [
    ["minerva", 34],
    ["glorieta-estampida", 33],
    ["jalisco", 82],
    ["estadio-akron", 103],
    ["matute-remus", 35],
  ]) {
    if (near(cameraPoint(places[key].point), r * z)) {
      playStory(placesWithStories.get(key), { stay: viewport.selected === key });
      return true;
    }
  }
  return false;
}

export function shareStory(m) {
  m.set("hora", world.minutes);
  if (world.mode !== "auto" || world.event)
    m.set("clima", world.mode === "auto" ? (world.rain ? "rain" : "clear") : world.mode);
  if (!viewport.illustrated) m.set("arte", "0");
  if (!clockState.playing) m.set("pausa", "1");
  if (clockState.multiplier === 2) m.set("velocidad", "2");
  m.set("instante", elapsed.toFixed(3));
  const e = world.event;
  if (!e) return;
  m.set("guino", e.id);
  m.set("toques", e.count);
  m.set("opcion", e.option);
  m.set("lado", e.side);
  // Past the finale, share the scene while the birds or horses are still visible.
  const age = elapsed - e.start;
  const ended = (e.id === "campanas" && age > (e.count === 3 ? 8 : 4)) || (e.id === "estampida" && age > 9);
  m.set("fase", (ended ? 3.3 : age).toFixed(3));
}
export function restoreStory(m) {
  const hour = readNumber(m, "hora", 0, 1439);
  setHour(hour === null ? null : Math.trunc(hour));
  world.mode = ["clear", "rain"].includes(m.get("clima")) ? m.get("clima") : "auto";
  viewport.illustrated = m.get("arte") !== "0";
  controls();
  const id = m.get("guino");
  if (!Object.hasOwn(stories, id)) return false;
  playStory(id, {
    count: readNumber(m, "toques", 1, 3),
    option: readNumber(m, "opcion", 0, 3),
    side: readNumber(m, "lado", 0, 1),
    age: readNumber(m, "fase", 0, 1e8),
  });
  return true;
}
export function initStories() {
  controls();
  byId("close-play").onclick = () => closePanel(true);
  byId("play-stories").addEventListener("click", controls);
  byId("album").ontoggle = displayAlbum;
  function changeHour(m) {
    if (world.event) {
      updateSelection(null);
      tip.hidden = true;
    }
    setHour(m);
    controls();
    queueRedraw();
  }
  byId("city-hour").oninput = (e) => changeHour(Number(e.target.value));
  byId("city-now").onclick = () => {
    world.mode = "auto";
    changeHour(null);
  };
  byId("sky-choice").onchange = (e) => {
    if (world.event?.id === "tormenta") {
      updateSelection(null);
      tip.hidden = true;
    }
    world.mode = e.target.value;
    queueRedraw();
  };
  byId("listen").onclick = (e) => {
    const on = toggleSound();
    e.currentTarget.setAttribute("aria-pressed", String(on));
    e.currentTarget.textContent = on ? "Silenciar" : "Activar sonido";
  };
  byId("art-layer").onclick = () => {
    if (viewport.illustrated && places[viewport.selected]?.neighborhood && world.event) {
      clearStory();
      tip.hidden = true;
    }
    viewport.illustrated = !viewport.illustrated;
    controls();
    queueRedraw();
  };
  for (const [id, name] of Object.entries(occasions)) action(byId("occasions"), name, () => playStory(id));
  for (const [side, b] of [...byId("belfries").children].entries())
    b.onclick = () => playStory("campanas", { side, stay: true });
  for (const id of Object.keys(stories)) {
    try {
      const card = JSON.parse(localStorage.getItem(prefix + id));
      if (card?.event?.id === id && typeof card.photo === "string") cards.set(id, card);
    } catch {
      /* Private browsing or an invalid entry. */
    }
  }
  displayAlbum();
  byId("surprise").onclick = () => {
    const all = Object.keys(stories).filter((id) => id !== world.event?.id);
    const unseen = all.filter((id) => !cards.has(id));
    const choices = unseen.length ? unseen : all;
    playStory(choices[Math.floor(Math.random() * choices.length)]);
  };
}
