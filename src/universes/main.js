import { plane } from "../core/projection.js";
import {
  worlds,
  districts,
  district,
  sceneHash,
  parseScene,
  clamp,
  plaza,
  riverView,
  crypt,
  dist,
  isNight,
  hour,
  dayAt,
} from "./model.js";
import { landscape } from "./terrain.js";
import { drawCity, hitMap } from "./paint.js";
import { passengers, gas, locals, activity, transport, tortas, drawLife } from "./life.js";
import { crowd } from "./crowd.js";
import { memories, memoryKey, remember, unlocked } from "./memory.js";
import { controls } from "./controls.js";
import { markup } from "./menu.js";
import style from "./style.css";
export { loadAtlas } from "./terrain.js";

export function start(dialog, host, atlas, params) {
  const controller = new AbortController(),
    signal = controller.signal;
  const state = {
    ...parseScene(params),
    time: 0,
    speed: 1,
    playing: !matchMedia("(prefers-reduced-motion: reduce)").matches,
    growing: false,
    windows: new Set(),
    flocks: [],
    bread: 0,
    nextGas: 0,
  };
  if (state.id === "luna") remember("luna", true);
  dialog.innerHTML = markup(unlocked());
  const $ = (s) => dialog.querySelector(s),
    btn = (id) => $('[data-do="' + id + '"]');
  $("style").textContent = style;
  const el = $(".u-view"),
    base = $(".u-city"),
    motion = $(".u-motion"),
    people = $(".u-people");
  const city = base.getContext("2d", { alpha: false }),
    c = motion.getContext("2d");
  const batch = crowd(people);
  const view = { w: dialog.clientWidth, h: dialog.clientHeight },
    cam = { x: 0, y: 0, z: 3 };
  const pick = document.createElement("canvas").getContext("2d");
  const { zoom, constrain } = controls(el, cam, view, state, signal, { tap, move, release, bark });
  const select = landscape(host, atlas, invalidate);
  const msg = $(".u-msg"),
    notice = $(".u-follow"),
    link = $(".u-link"),
    tool = $(".u-tool");
  const progress = $("#u-progress"),
    seed = $("#u-seed"),
    minute = $("#u-min");
  let dirty = true,
    baseView,
    frame,
    overlay = [],
    raf = 0,
    timer = 0,
    toastTimer,
    last = 0,
    lastBase = 0,
    settle = 0,
    quiet = 0,
    panel = null,
    storage = true;
  function wake() {
    if (!raf && !document.hidden && !signal.aborted) {
      clearTimeout(timer);
      raf = requestAnimationFrame(tick);
    }
  }
  function invalidate() {
    dirty = true;
    wake();
  }
  host.invalidate(invalidate);
  function toast(text, delay = 3300) {
    clearTimeout(toastTimer);
    msg.textContent = text;
    msg.hidden = false;
    toastTimer = setTimeout(() => (msg.hidden = true), delay);
  }
  function save() {
    storage = remember(memoryKey(state), state.saved);
    if (!storage) toast("Este navegador solo conserva los cambios durante la sesión.");
    sync();
    invalidate();
  }
  function sync() {
    const { id, saved, playing, growing, rain, hunt } = state;
    $("strong").textContent = worlds[id][0];
    seed.value = state.seed;
    btn("play").textContent = playing ? "Pausar" : "Reproducir";
    btn("speed").textContent = state.speed + "×";
    btn("rain").setAttribute("aria-pressed", rain);
    btn("sound").textContent = host.sound.enabled ? "Silenciar" : "Activar sonido";
    btn("grow").textContent = growing ? "Detener" : "Ver crecer";
    btn("dog").textContent = saved.dog ? "Birote ya vive aquí ✓" : "Adoptar a Birote";
    btn("dog").disabled = saved.dog;
    btn("memory").disabled = !saved.last;
    btn("hunt").textContent =
      saved.found.length === 7
        ? "Lluvia de birote"
        : (hunt ? "Siguiente torta" : "Buscar tortas") + " · " + saved.found.length + "/7";
    btn("ride").textContent =
      id === "rio" ? "Pasear en lancha" : id === "futuro" ? "Tomar el monorriel" : "Subir al tranvía";
    $("#u-saved").textContent =
      (storage ? "Se guarda en este navegador. " : "Solo en esta sesión. ") +
      "Las jacarandas crecen durante 30 días reales.";
    for (const choice of $("#u-worlds").querySelectorAll("button[data-do^='world:']"))
      choice.setAttribute("aria-pressed", choice.dataset.do === "world:" + id);
    syncTime();
  }
  function syncTime() {
    const text = hour(state.minutes);
    if ($("#u-time").textContent !== text) {
      $("#u-time").textContent = text;
      btn("clock").querySelector("span").textContent = text;
      minute.value = Math.floor(state.minutes);
    }
    const p = Math.floor(state.progress);
    if ($("output").textContent !== p + "%") {
      $("output").textContent = p + "%";
      progress.value = p;
    }
  }
  function show(name) {
    if (panel) {
      $("#u-" + panel).hidden = true;
      btn(panel).setAttribute("aria-expanded", "false");
    }
    panel = panel === name ? null : name;
    if (panel) {
      $("#u-" + panel).hidden = false;
      btn(panel).setAttribute("aria-expanded", "true");
      msg.hidden = true;
      link.hidden = true;
      cancel();
    }
  }
  function stop() {
    state.following = null;
    notice.hidden = true;
  }
  function cancel() {
    state.tool = null;
    tool.hidden = true;
  }
  function reset() {
    state.saved = memories(state);
    state.hunt = false;
    state.windows.clear();
    state.nextGas = 0;
    state.nextSong = 0;
    state.nextChime = 0;
    state.flocks = [];
    state.bread = 0;
    state.vendor = null;
    quiet = 0;
    state.night = isNight(state.minutes);
    state.growing = false;
    stop();
    cancel();
    sync();
    invalidate();
  }
  function fly(p, z = cam.z) {
    stop();
    cam.x = p[0];
    cam.y = p[1];
    cam.z = z;
    constrain();
    quiet = 0;
    state.vendor = null;
    invalidate();
  }
  function home() {
    fly(
      state.id === "rio"
        ? riverView
        : state.id === "infinita"
          ? [0, 0]
          : state.id === "tianguis"
            ? [-270, 155]
            : plaza,
      clamp(Math.min(view.h / 223, view.w / 318), 1.95, 5),
    );
  }
  function change(id) {
    const prior = state.id;
    state.id = id;
    if (id === "futuro" || id === "luna") state.minutes = 1220;
    else if ((prior === "futuro" || prior === "luna") && isNight(state.minutes)) state.minutes = 970;
    state.progress = 100;
    reset();
    if (
      ["infinita", "origen", "rio", "tranvia", "futuro"].includes(id) ||
      ["infinita", "rio"].includes(prior)
    )
      home();
    toast(worlds[id][1]);
  }
  function timed(m, manual = true) {
    const phase = (val) => (isNight(val) ? 0 : Math.floor(val / 30) + (val >= 1030 || val < 480 ? 60 : 0));
    if (phase(m) !== phase(state.minutes)) dirty = true;
    state.minutes = m;
    state.night = isNight(m);
    syncTime();
    if (manual) wake();
  }
  function follow(person) {
    if ((state.id === "infinita" || state.id === "origen") && (person.id < 4 || person === gas))
      change("tianguis");
    if (state.progress < 15) {
      state.progress = 100;
      invalidate();
    }
    fly(activity(person, state).p, Math.max(5, cam.z));
    state.following = person;
    notice.hidden = false;
    if (!state.playing) toast("La ciudad está en pausa. Pulsa Reproducir en el reloj.");
    wake();
  }
  function bark() {
    for (let j = 0; j < 3; j++) host.sound.note(340 + j * 30, 0.21, 0.24, -0.5 + j * 0.4, j * 0.24, 98);
    toast("¡Guau, guau! Ya despertaste a los perros.");
  }
  function move(zooming) {
    if (!zooming) stop();
    state.vendor = null;
    quiet = 0;
    link.hidden = true;
    if (panel) show(null);
    settle = performance.now() + 120;
    wake();
  }
  function release() {
    settle = 0;
    wake();
  }
  function nextTorta() {
    if (state.saved.found.length === 7) {
      state.bread = state.time + 11;
      state.hunt = false;
      toast("¡Lluvia de birote!");
      wake();
      return;
    }
    state.hunt = true;
    const i = tortas.findIndex((p, i) => !state.saved.found.includes(i));
    const [x, y] = tortas[i];
    fly([x + 20, y + 12], 3.35);
    toast("Busca el birote con salsa y tócalo. Llevas " + state.saved.found.length + " de 7.");
  }
  function tap(p) {
    if (panel) {
      show(null);
      return;
    }
    if (!frame) return;
    link.hidden = true;
    const target = hitMap(pick, frame.hits, ...p, Math.max(2, 8 / cam.z), state.tool === "roof");
    const { saved } = state;
    if (state.tool) {
      if (state.tool === "roof") {
        if (target?.kind !== "house") {
          toast("Elige una casa o un edificio sin monumento.");
          return;
        }
        if (!saved.roofs.includes(target.o.id)) saved.roofs.push(target.o.id);
        toast("¡Azotea lista para la fiesta!");
      } else {
        if (target) {
          toast("Elige una banqueta o plaza libre.");
          return;
        }
        if (state.tool === "bike") saved.items = saved.items.filter((a) => a.kind !== "bike");
        saved.items.push({ p, kind: state.tool, day: dayAt() });
        toast(state.tool === "bike" ? "Bici estacionada." : "Tu jacaranda ya echó raíces.");
      }
      saved.last = p;
      cancel();
      save();
      return;
    }
    const item = overlay.findLast((o) => dist(p, o.p) < Math.max(3, (o.kind === "person" ? 8 : 14) / cam.z));
    if (item?.kind === "torta") {
      saved.found.push(item.i);
      save();
      if (saved.found.length === 7) nextTorta();
      else toast("¡Con todo! " + saved.found.length + "/7 · Ve a Guiños para la siguiente pista.");
    } else if (item?.kind === "person") follow(item.person);
    else if (item?.kind === "vendor") toast("¡Tejuino con nieve de limón y sal!");
    else if (target?.kind === "tank") {
      state.flocks.push({ p, t: state.time });
      host.sound.note(720, 0.27, 0.18, 0, 0, 1410);
      toast("¡Volaron las palomas!");
      wake();
    } else if (target?.kind === "house") {
      if (state.night) {
        const id = target.o.id;
        if (state.windows.has(id)) state.windows.delete(id);
        else state.windows.add(id);
        invalidate();
      } else
        toast(
          districts[target.o.district][2] +
            " · " +
            Math.round(target.h) +
            " m. Vuelve de noche para encender las ventanas.",
        );
    } else if (target?.key === "cathedral") host.sound.bell(0);
    else if (state.following) stop();
  }
  async function share() {
    const url = location.href.split("#")[0] + sceneHash(state, cam);
    try {
      await navigator.clipboard.writeText(url);
      toast("Enlace copiado con mundo, semilla, hora y encuadre.");
    } catch {
      link.value = url;
      link.hidden = false;
      link.focus();
      link.select();
    }
  }
  function action(code) {
    const [id, key] = code.split(":");
    if (["worlds", "places", "clock", "garden", "people", "secrets"].includes(id)) {
      show(id);
      return;
    }
    if (!["play", "speed", "day", "night", "rain", "sound"].includes(id)) show(null);
    switch (id) {
      case "exit":
        dialog.close();
        return;
      case "world":
        change(key);
        break;
      case "area":
        fly(districts[key][1], 3);
        toast(districts[key][2]);
        break;
      case "fit":
        home();
        break;
      case "plus":
        zoom(1.3);
        break;
      case "minus":
        zoom(1 / 1.3);
        break;
      case "stop":
        stop();
        break;
      case "cancel":
        cancel();
        break;
      case "share":
        share();
        break;
      case "play":
        state.playing = !state.playing;
        last = 0;
        break;
      case "speed":
        state.speed = state.speed === 1 ? 10 : state.speed === 10 ? 60 : 1;
        break;
      case "day":
        timed(780);
        break;
      case "night":
        timed(1230);
        break;
      case "rain":
        state.rain = !state.rain;
        invalidate();
        break;
      case "sound":
        host.sound.toggleSound();
        state.nextGas = 0;
        state.nextSong = 0;
        state.nextChime = 0;
        break;
      case "dice":
        state.seed = (state.seed + 1 + Math.floor(Math.random() * 999999)) % 1000000;
        reset();
        break;
      case "grow":
        if (!state.growing && state.progress >= 100) state.progress = 0;
        state.growing = !state.growing;
        invalidate();
        break;
      case "tree":
      case "bike":
      case "roof":
        cancel();
        state.tool = id;
        tool.hidden = false;
        tool.querySelector("span").textContent = {
          tree: "Toca el suelo para plantar",
          bike: "Elige dónde dejar la bici",
          roof: "Toca una azotea para decorarla",
        }[id];
        break;
      case "memory":
        if (state.saved.last) fly(state.saved.last, 6);
        break;
      case "dog":
        state.saved.dog = true;
        save();
        bark();
        toast("Birote va contigo a todas partes.");
        break;
      case "follow":
        follow(locals[Number(key)]);
        break;
      case "gas":
        follow(gas);
        break;
      case "ride":
        if (transport(state.id) === gas) change("tranvia");
        follow(transport(state.id));
        break;
      case "hunt":
      case "music":
      case "game":
      case "ghost": {
        if (state.id === "infinita" || state.id === "origen") change("tianguis");
        if (id === "hunt") {
          nextTorta();
          break;
        }
        state.rain = false;
        state.progress = 100;
        state.speed = 1;
        if (id === "music") {
          timed(1080);
          fly([-258, 195], 6);
          toast("¡Que empiecen los sones!");
        }
        if (id === "game") {
          timed(1260);
          fly(plane(host.scene.metroPlaces.jalisco.point), 3.7);
          toast("¡Se acabó el partido!");
        }
        if (id === "ghost") {
          timed(0);
          fly(crypt, 6);
          toast("Belén a medianoche. ¿Viste quién anda ahí?");
        }
        break;
      }
    }
    sync();
    wake();
  }
  dialog.addEventListener(
    "cancel",
    (e) => {
      if (panel || state.tool) {
        e.preventDefault();
        show(null);
        cancel();
      }
    },
    { signal },
  );
  dialog.addEventListener(
    "click",
    (e) => {
      const b = e.target.closest("[data-do]");
      if (b) action(b.dataset.do);
    },
    { signal },
  );
  seed.onchange = () => {
    state.seed = clamp(Math.floor(Number(seed.value) || 0), 0, 999999);
    reset();
  };
  minute.oninput = () => timed(Number(minute.value));
  progress.oninput = () => {
    state.growing = false;
    state.progress = Number(progress.value);
    sync();
    invalidate();
  };

  function resize() {
    view.w = dialog.clientWidth;
    view.h = dialog.clientHeight;
    view.dpr = Math.min(devicePixelRatio, 1.75, Math.sqrt(3200000 / (view.w * view.h)));
    for (const canvas of [people, motion]) {
      canvas.width = Math.ceil(view.w * view.dpr);
      canvas.height = Math.ceil(view.h * view.dpr);
      canvas.style.width = view.w + "px";
      canvas.style.height = view.h + "px";
    }
    constrain();
    invalidate();
  }
  function render(now) {
    const { w, h, dpr } = view;
    const preview = state.growing || settle > now;
    const ww = Math.ceil(w * 1.24),
      hh = Math.ceil(h * 1.24);
    const scale = preview ? Math.min(1, dpr) : dpr;
    const width = ww / cam.z,
      height = hh / cam.z;
    const left = cam.x - width / 2,
      top = cam.y - height / 2;
    if (base.width !== Math.round(ww * scale) || base.height !== Math.round(hh * scale)) {
      base.width = Math.round(ww * scale);
      base.height = Math.round(hh * scale);
      base.style.width = ww + "px";
      base.style.height = hh + "px";
    }
    const sx = base.width / width,
      sy = base.height / height;
    city.setTransform(sx, 0, 0, sy, -left * sx, -top * sy);
    baseView = { left, top, width, height, z: cam.z, preview };
    dirty = false;
    const layers = select([left, top, left + width, top + height], state);
    frame = drawCity(city, baseView, layers, state, preview);
    frame.people = passengers(frame.routes, state.seed);
    lastBase = now;
  }
  function tick(now) {
    raf = 0;
    if (document.hidden || signal.aborted || !dialog.open) return;
    const dt = last ? clamp((now - last) / 1000, 0, 0.16) : 0;
    last = now;
    const { w, h, dpr } = view;
    const active = state.playing;
    if (active || state.flocks.length || state.bread > state.time) {
      state.time += dt;
      state.flocks = state.flocks.filter((f) => state.time - f.t < 3);
    }
    if (active) {
      timed((state.minutes + dt * state.speed) % 1440, false);
      quiet += dt;
      if (quiet > 15 && !state.vendor && !state.following && frame && state.progress > 80) {
        const p = frame.routes
          .map((o) => o.a)
          .find((p) => dist(p, [cam.x, cam.y]) < (Math.min(w, h) * 0.28) / cam.z);
        if (p) {
          state.vendor = p;
          toast("Llegó el tejuino a la esquina. Busca el carrito amarillo.");
        }
      }
    }
    if (state.growing) {
      state.progress = Math.min(100, state.progress + dt * 8.333);
      if (state.progress >= 100) {
        state.growing = false;
        sync();
      }
      if (!state.growing || now - lastBase > 85) dirty = true;
      syncTime();
    }
    if (state.following) {
      const { p, action } = activity(state.following, state);
      [cam.x, cam.y] = p;
      const title =
        state.following.name +
        (state.following.area ? " · " + state.following.job + " en " + state.following.area : "") +
        " · " +
        action;
      if (notice.firstChild.textContent !== title) notice.firstChild.textContent = title;
      if (
        state.following.id === 0 &&
        !state.rain &&
        state.minutes >= 480 &&
        state.minutes < 1080 &&
        !state.saved.cafe
      ) {
        state.saved.cafe = true;
        save();
        toast("¡Lupita inauguró su café en la plaza!");
      }
    }
    const moving = settle > now;
    if (baseView) {
      const { left, top, width, height, z, preview } = baseView;
      if (
        cam.x - w / (2 * cam.z) < left ||
        cam.y - h / (2 * cam.z) < top ||
        cam.x + w / (2 * cam.z) > left + width ||
        cam.y + h / (2 * cam.z) > top + height ||
        (!moving && (z !== cam.z || (preview && !state.growing)))
      )
        dirty = true;
    }
    if (dirty) render(now);
    base.style.transform =
      "translate3d(" +
      (w / 2 + (baseView.left - cam.x) * cam.z) +
      "px," +
      (h / 2 + (baseView.top - cam.y) * cam.z) +
      "px,0) scale(" +
      cam.z / baseView.z +
      ")";
    const pos = [cam.x, cam.y],
      key = district(pos);
    const label =
      state.id === "infinita"
        ? "Sin fin"
        : dist(pos, crypt) < 180
          ? "Belén"
          : dist(pos, plane(host.scene.metroPlaces.jalisco.point)) < 200
            ? "Estadio Jalisco"
            : key === "periferia" && dist(pos, districts.periferia[1]) > 990
              ? "Periferia"
              : districts[key][0];
    if (btn("places").lastChild.textContent !== label) btn("places").lastChild.textContent = label;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, motion.width, motion.height);
    // Hit tests use projected metres and an identity matrix, independent of pixel density.
    frame.pick = pick;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    overlay = drawLife(c, batch, state, cam, view, frame, host);
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (moving) wake();
    else if (active || state.growing || state.flocks.length || state.time < state.bread)
      timer = setTimeout(wake, 22);
  }
  document.addEventListener(
    "visibilitychange",
    () => {
      last = 0;
      wake();
    },
    { signal },
  );
  reset();
  resize();
  if (state.camera) {
    const [x, y, z] = state.camera;
    fly([x, y], z);
  } else home();
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(dialog);
  el.focus({ preventScroll: true });
  toast(worlds[state.id][1]);
  return () => {
    controller.abort();
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    clearTimeout(toastTimer);
    resizeObserver.disconnect();
    batch.dispose();
    for (const canvas of [base, motion, people]) canvas.width = canvas.height = 1;
  };
}
