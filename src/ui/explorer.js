import { readManifest } from "../data/resources.js";
import { trafficPanel } from "./traffic-panel.js";
import {
  stopCamera,
  trackedCarriage,
  resumeCarriage,
  focusPlace,
  glide,
  limitPan,
  queueRedraw,
  reset,
  showTip,
  updateSelection,
} from "../core/navigation.js";
import { places } from "../places/catalog.js";
import { cosine, mapInput, plane, scene, sine, tilt, tip, viewport, zoomMax } from "../core/viewport.js";
import {
  fullNetwork,
  networkFloor,
  networkStations,
  projectedBounds,
  stationIndex,
  stationView,
  strokeByGroup,
  transitGroups,
  transitState,
  visitLine,
} from "../mobility/transit.js";
import { icon } from "./map-labels.js";
import { pathLife, pedestrianState } from "../mobility/pedestrians.js";
import { seeExchange, platformState, exchangeKey } from "../mobility/platforms.js";
import { districtAt, drawDistrict } from "../places/districts.js";
import {
  airArchive,
  airTimer,
  archiveIndex,
  archiveTime,
  flightState,
  followNearby,
  localRelay,
  pollAir,
  selectArchive,
  updateSkyUI,
  viewSky,
} from "../sky/flights.js";
import {
  arrivalOverview,
  decodedPictures,
  metPictures,
  metU,
  metV,
  metropolitanOverview,
  metro,
  regionRadius,
} from "../tiles/metropolis.js";
import {
  civicKinds,
  civicSites,
  foldStationName,
  sitesById,
  visitCivicSite,
  visitStationModel,
} from "../places/civic.js";
import { aliases, fold as folded, secrets, stories } from "../experiences/catalog.js";
import { readNumber, world } from "../experiences/calendar.js";
import { initStories, playStory, shareStory, restoreStory } from "./stories.js";
import { elapsed, clockState, seek, syncPlay } from "../mobility/animation.js";
import { refreshWeather, weatherLabel, weatherState, weatherTimer } from "../sky/weather.js";

let openPane = null;
let tourDue = 0;
let tourStep = 0;
let panes;
let paneButtons;
let searchBox;
let searchResults;
function closePanel(returnFocus = false) {
  const prev = openPane;
  if (!prev) return;
  document.getElementById("pane-" + prev).hidden = true;
  const btn = paneButtons.find((b) => (b.dataset.panel || "creditos") === prev);
  btn?.setAttribute("aria-expanded", "false");
  if (returnFocus) btn?.focus();
  trafficPanel.open = false;
  openPane = null;
  queueRedraw();
}
function togglePanel(id) {
  if (id === openPane) {
    closePanel(true);
    return;
  }
  closePanel();
  openPane = id;
  document.getElementById("pane-" + id).hidden = false;
  paneButtons.find((b) => (b.dataset.panel || "creditos") === id)?.setAttribute("aria-expanded", "true");
  if (id === "buscar") {
    searchBox.value = "";
    loadStreetSearch();
    renderSearch();
    searchBox.focus();
  }
  queueRedraw();
}
let destinations;
let streetStatus = "idle";
async function loadStreetSearch() {
  if (streetStatus === "loading" || streetStatus === "ready") return;
  streetStatus = "loading";
  try {
    const rows = await readManifest(scene.streetIndex);
    for (const [name, x, y] of rows)
      if (name !== "Calzada Lázaro Cárdenas")
        destinations.push({
          name,
          sub: "Calle · " + (districtAt(x, y)?.[0] || "Guadalajara"),
          go: () => {
            closePanel();
            stopTour();
            enterCity();
            updateSelection(null);
            const [u, v] = plane([x, y]);
            glide({
              x: u,
              y: v,
              z: 2.5,
            });
            showTip(name, districtAt(x, y)?.[0] || "Guadalajara");
          },
        });
    streetStatus = "ready";
  } catch {
    streetStatus = "error";
  }
  if (openPane === "buscar") renderSearch();
}
function chooseDestination(item) {
  closePanel();
  stopTour();
  item.go();
  mapInput.focus({
    preventScroll: true,
  });
}
function rank(d, q) {
  const exact = d.names.includes(q);
  return (
    Number(exact) * 8 +
    Number(exact && d.mapped) * 4 +
    Number(d.names[0].startsWith(q)) * 2 +
    Number(!!d.featured)
  );
}
function renderSearch() {
  const q = folded(searchBox.value),
    words = q.split(" ");
  const matches = q
    ? destinations
        .filter((d) => {
          if (!d.names) {
            d.names = [d.name, ...(d.alias || "").split(" | ")].map(folded);
            d.index = d.names.join(" ") + " " + folded(d.sub || "");
          }
          return words.every((word) => d.index.includes(word));
        })
        .sort((a, b) => rank(b, q) - rank(a, q))
    : destinations;
  if (Object.hasOwn(secrets, q)) {
    const id = secrets[q];
    matches.unshift({
      name: stories[id][1],
      sub: "Guiño · " + stories[id][2],
      go: () => playStory(id, q === "sin chile" ? { option: 3 } : {}),
    });
  }
  searchResults.replaceChildren();
  for (const item of matches.slice(0, q ? 14 : 5)) {
    const row = document.createElement("li"),
      button = document.createElement("button"),
      meta = document.createElement("small");
    button.type = "button";
    button.append(document.createTextNode(item.name));
    meta.textContent = item.sub;
    button.append(meta);
    button.onclick = () => chooseDestination(item);
    row.append(button);
    searchResults.append(row);
  }
  if (!matches.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent =
      streetStatus === "loading"
        ? "Buscando calles…"
        : streetStatus === "error"
          ? "No se cargaron las calles. Vuelve a abrir Buscar."
          : "Sin coincidencias";
    searchResults.append(li);
  }
}
function switchLayer(selector, set) {
  const btn = document.querySelector(selector);
  btn.onclick = () => {
    const on = btn.getAttribute("aria-pressed") !== "true";
    btn.setAttribute("aria-pressed", String(on));
    set(on);
    queueRedraw();
  };
}
let fullscreenButton;
function enterCity() {
  transitState.networkWide = false;
  transitState.chosenGroup = null;
  viewport.zoomMin = Math.min(viewport.width / 21600, viewport.height / 14800);
}
function visitPlaza() {
  closePanel();
  enterCity();
  updateSelection(null);
  const [x, y] = plane(pathLife.plaza);
  glide({
    x,
    y: y - 9,
    z: viewport.width < 550 ? 3.7 : 4.05,
  });
  showTip("Plaza de la Liberación", "Centro Histórico");
}
const tourPlaces = [
  "plaza",
  "santa-tere",
  "anden",
  "americana",
  "analco",
  "cielo",
  "nueve-esquinas",
  "chapalita",
  "tlaquepaque-centro",
  "el-sauz",
  "cabanas",
];
function stopTour() {
  tourDue = 0;
  const controls = document.querySelector("#tour-controls");
  controls.hidden = true;
}
function advanceTour() {
  tourDue = 0;
  const key = tourPlaces[tourStep % tourPlaces.length];
  if (key === "plaza") visitPlaza();
  else if (key === "anden") seeExchange();
  else if (key === "cielo") viewSky();
  else focusPlace(key);
  document.querySelector("#tour-controls").hidden = false;
  document.querySelector("#tour-count").textContent = tourStep + 1 + " / " + tourPlaces.length;
  tourDue = elapsed + 16;
}
export function tickTour() {
  if (tourDue && elapsed >= tourDue) {
    if (tourStep === tourPlaces.length - 1) stopTour();
    else {
      tourStep++;
      advanceTour();
    }
  }
}
let locator;
let locatorCanvas;
let locatorCtx;
let locatorBackground = null;
function locatorRect() {
  if (
    !transitState.networkWide &&
    Math.hypot(viewport.camera.x - metU, (viewport.camera.y - metV) / tilt) > regionRadius * 0.87
  )
    return [-25080, -16330, 51200, 33600];
  if (!transitState.networkWide) return [metU - 11200, metV - 7250, 22400, 14500];
  const [l, t, r, b] = projectedBounds,
    scale = Math.max((r - l + 2700) / 300, (b - t + 2200) / 188);
  return [(l + r - 300 * scale) / 2, (t + b - 188 * scale) / 2, 300 * scale, 188 * scale];
}
function drawLocator() {
  if (!locator.offsetWidth) return;
  const [l, t, w, h] = locatorRect(),
    cw = locatorCanvas.width,
    ch = locatorCanvas.height;
  const wide = transitState.networkWide;
  const overview = [arrivalOverview, metropolitanOverview].find((image) => decodedPictures.has(image));
  const surroundings = wide || w === 51200 ? metPictures["entorno-mini"] : null;
  const outer = decodedPictures.has(surroundings) ? surroundings : null;
  if (
    !locatorBackground ||
    locatorBackground.wide !== wide ||
    locatorBackground.w !== w ||
    locatorBackground.overview !== overview ||
    locatorBackground.outer !== outer
  ) {
    const bg = document.createElement("canvas");
    bg.width = cw;
    bg.height = ch;
    const ctx = bg.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#e5ddc6";
    ctx.fillRect(0, 0, cw, ch);
    ctx.scale(cw / w, ch / h);
    ctx.translate(-l, -t);
    if (outer) {
      ctx.save();
      ctx.transform(cosine, sine * tilt, -sine, cosine * tilt, 0, 0);
      const [west, south, east, north] = metro.valleyBounds;
      ctx.drawImage(outer, west, -north, east - west, north - south);
      ctx.restore();
    }
    if (overview) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(metU, metV, regionRadius, regionRadius * tilt, 0, 0, 2 * Math.PI);
      ctx.clip();
      ctx.drawImage(overview, -10680, -6730, 5368 / 0.256, 3540 / 0.256);
      ctx.restore();
    }
    if (wide || !overview)
      for (const [k, paths] of strokeByGroup) {
        ctx.strokeStyle = transitGroups[k].color;
        ctx.lineWidth = (w / cw) * 1.6;
        for (const path of Object.values(paths)) ctx.stroke(path);
      }
    locatorBackground = { canvas: bg, wide, w, overview, outer };
  }
  const ctx = locatorCtx;
  ctx.drawImage(locatorBackground.canvas, 0, 0);
  const x = ((viewport.camera.x - l) / w) * cw,
    y = ((viewport.camera.y - t) / h) * ch;
  const dw = Math.max(12, (viewport.width / viewport.camera.z / w) * cw),
    dh = Math.max(10, (viewport.height / viewport.camera.z / h) * ch);
  ctx.fillStyle = "#fff4ce30";
  ctx.fillRect(x - dw / 2, y - dh / 2, dw, dh);
  ctx.strokeStyle = "#fff7de";
  ctx.lineWidth = 4;
  ctx.strokeRect(x - dw / 2, y - dh / 2, dw, dh);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#8b3828";
  ctx.strokeRect(x - dw / 2, y - dh / 2, dw, dh);
}
let stationPicker;
let recSelect;
let firstPlace;
let airModeSelect;
function restoreView() {
  const m = new URLSearchParams(location.hash.slice(1)),
    s = m.get("vista");
  stopTour();
  stopCamera();
  closePanel();
  updateSelection(null);
  enterCity();
  tip.hidden = true;
  const seconds = readNumber(m, "instante", 0, 1e8);
  if (seconds !== null) {
    seek(seconds);
    if (clockState.multiplier !== (m.get("velocidad") === "2" ? 2 : 1))
      document.getElementById("speed").click();
  }
  if (m.get("pausa") === "1") {
    clockState.playing = false;
    syncPlay();
  }
  const story = restoreStory(m);
  queueRedraw();
  if (!s) {
    if (story) return;
    const station = m.get("estacion"),
      group = m.get("linea"),
      site = m.get("lugar"),
      hood = m.get("barrio"),
      sceneKey = m.get("escena");
    if (station) {
      const list = stationIndex.get(foldStationName(station)),
        item = list?.find((s) => !group || s.groups.has(group));
      if (item) visitStationModel(item);
    } else if (site === "w643700563" || site === "w180399790")
      focusPlace(site === "w643700563" ? "charros" : "astros");
    else if (Object.hasOwn(scene.venueRedirects, site)) focusPlace(scene.venueRedirects[site]);
    else if (sitesById.has(site)) visitCivicSite(sitesById.get(site));
    else if (Object.hasOwn(places, site)) focusPlace(site);
    else if (Object.hasOwn(scene.neighborhoods, hood)) focusPlace(hood);
    else if (sceneKey === "anden") seeExchange(m.get("anden"));
    else if (sceneKey === "cielo") viewSky();
    return;
  }
  const parts = s.split(",").map(Number);
  if (parts.length !== 3 || !parts.every(Number.isFinite)) return;
  const [x, y, z] = parts;
  if (Math.abs(x) > 125000 || Math.abs(y) > 85000 || z < 0.012 || z > zoomMax) return;
  if (m.has("anden") && !story) seeExchange(m.get("anden"));
  else if (m.has("calandria") && !story) resumeCarriage(m.get("calandria"));
  else if (!story && Object.hasOwn(places, m.get("lugar"))) focusPlace(m.get("lugar"));
  stopCamera();
  const sky = m.get("aire");
  if (sky === "archivo" || sky === "vivo") {
    flightState.airMode = sky === "vivo" && localRelay ? "live" : "archive";
    if (flightState.airMode === "archive") {
      const id = m.get("vuelo"),
        i = airArchive.findIndex((f) => f.call + "-" + f.pts[0][0] === id);
      selectArchive(Math.max(0, i));
      const t = Number(m.get("t"));
      const p = airArchive[archiveIndex].pts;
      if (t >= p[0][0] && t < p.at(-1)[0]) {
        flightState.archiveStart = t;
        flightState.archiveElapsed = elapsed;
      }
    }
    flightState.skyMode = true;
    flightState.planesOn = true;
    document.getElementById("plane-layer").setAttribute("aria-pressed", "true");
  }
  transitState.networkWide = flightState.skyMode || m.get("red") === "1";
  viewport.zoomMin = flightState.skyMode
    ? 0.012
    : transitState.networkWide
      ? Math.min(viewport.zoomMin, networkFloor())
      : viewport.zoomMin;
  viewport.camera = {
    x,
    y,
    z,
  };
  limitPan();
  updateSkyUI();
  queueRedraw();
}

export function initExplorerState() {
  initStories();
  panes = Array.from(document.querySelectorAll(".atlas-pane"));
  paneButtons = Array.from(document.querySelectorAll("[data-panel],#credit-toggle"));
  searchBox = document.querySelector("#find-place");
  searchResults = document.querySelector("#find-results");
  for (const btn of paneButtons)
    btn.addEventListener("click", () => togglePanel(btn.dataset.panel || "creditos"));
  document.querySelector("#credits-close").onclick = () => closePanel(true);
  document.addEventListener("pointerdown", (e) => {
    if (openPane && !e.target.closest(".atlas-pane,.atlas-bar,#credit-toggle,#play-stories")) closePanel();
  });
  document.addEventListener("keydown", (e) => {
    if (document.getElementById("universes")?.open) return;
    if (e.key === "Escape" && openPane) {
      e.preventDefault();
      closePanel(true);
      return;
    }
    if (
      e.key === "/" &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !e.target.matches("input,select,textarea,[contenteditable=true]")
    ) {
      e.preventDefault();
      if (openPane !== "buscar") togglePanel("buscar");
      else searchBox.focus();
    }
  });
  destinations = Object.entries(places).map(([key, p]) => ({
    name: p.name,
    sub: p.kind ? p.kind + " · " + p.zone : p.neighborhood ? "Barrio" : p.zone || "Centro",
    alias: [p.alias, p.short, aliases[key]].filter(Boolean).join(" | "),
    mapped: !!(p.contributed || p.mappedVenue || p.terrainRadius),
    go: () => focusPlace(key),
  }));
  for (const [key, p] of Object.entries(places))
    for (const a of p.campusAnchors || []) {
      destinations.push({
        name: a.name,
        sub: p.short,
        alias: a.name + " " + p.short,
        go: () => {
          enterCity();
          updateSelection(key);
          const [x, y] = plane(a.point);
          glide({
            x,
            y: y - 5,
            z: viewport.width < 550 ? 2.0 : 2.65,
          });
          showTip(a.name, p.name);
        },
      });
    }
  for (const s of networkStations)
    destinations.push({
      name: s.name,
      sub:
        "Estación · " +
        [...s.groups].map((k) => (k.startsWith("L") ? "Mi Tren " + k : transitGroups[k].name)).join(" · "),
      go: () => stationView(s),
    });
  searchBox.addEventListener("input", renderSearch);
  searchBox.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      searchResults.querySelector("button")?.focus();
    } else if (e.key === "Enter") {
      e.preventDefault();
      searchResults.querySelector("button")?.click();
    }
  });
  searchResults.addEventListener("keydown", (e) => {
    if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    const row = e.target.closest("li");
    if (e.key === "ArrowUp") (row.previousElementSibling?.firstElementChild || searchBox).focus();
    else row.nextElementSibling?.firstElementChild?.focus();
  });
  for (const [k, g] of Object.entries(transitGroups)) {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "line-row";
    row.dataset.line = k;
    row.setAttribute("aria-label", "Ver " + g.name + " en el mapa");
    row.innerHTML =
      '<span class="route-pill"></span><span><strong></strong><small></small></span>' + icon("chevron");
    row.children[0].textContent = k === "MA" ? "L5" : k;
    row.children[0].style.background = g.color;
    row.querySelector("strong").textContent = g.name;
    row.querySelector("small").textContent = g.extent;
    row.onclick = () => visitLine(k);
    document.querySelector("#transit-list").append(row);
  }
  document.querySelector("#network-fit").onclick = fullNetwork;
  switchLayer("#ped-layer", (on) => (pedestrianState.streetLifeVisible = on));
  switchLayer("#car-layer", (on) => (pedestrianState.carsVisible = on));
  switchLayer("#stop-layer", (on) => (transitState.showStops = on));
  document.querySelector("#brand-home").onclick = reset;
  fullscreenButton = document.querySelector("#fullscreen");
  if (!document.fullscreenEnabled) fullscreenButton.hidden = true;
  else {
    fullscreenButton.onclick = async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        showTip("Pantalla completa", "Tu navegador no permitió cambiar la vista.");
      }
    };
    document.addEventListener("fullscreenchange", () => {
      const msg = document.fullscreenElement ? "Salir de pantalla completa" : "Pantalla completa";
      fullscreenButton.title = msg;
      fullscreenButton.setAttribute("aria-label", msg);
    });
  }
  document.querySelector("#plaza-view").onclick = () => {
    stopTour();
    visitPlaza();
  };
  document.querySelector("#tour-start").onclick = () => {
    closePanel();
    stopTour();
    tourStep = 0;
    advanceTour();
  };
  document.querySelector("#tour-next").onclick = () => {
    tourStep = (tourStep + 1) % tourPlaces.length;
    advanceTour();
  };
  document.querySelector("#tour-end").onclick = stopTour;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopTour();
  });
  mapInput.addEventListener("pointerdown", stopTour);
  mapInput.addEventListener("wheel", stopTour, {
    passive: true,
  });
  mapInput.addEventListener("keydown", (e) => {
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "+", "-", "=", "0"].includes(e.key)) stopTour();
  });
  for (const id of ["zoom-in", "zoom-out", "fit", "region-fit", "carriage-view", "names"])
    document.querySelector("#" + id).addEventListener(
      "click",
      () => {
        stopTour();
        closePanel();
        if (id === "region-fit" || id === "carriage-view") enterCity();
      },
      {
        capture: true,
      },
    );
  document.querySelector("#place-picker").addEventListener(
    "change",
    () => {
      stopTour();
      closePanel();
    },
    {
      capture: true,
    },
  );
  for (const el of document.querySelectorAll(".neighborhood-card,.map-tag"))
    el.addEventListener(
      "click",
      () => {
        stopTour();
        closePanel();
      },
      {
        capture: true,
      },
    );
  locator = document.querySelector("#minimap");
  locatorCanvas = locator.querySelector("canvas");
  locatorCtx = locatorCanvas.getContext("2d");
  locator.onclick = (e) => {
    closePanel();
    stopTour();
    if (!e.detail) {
      document.querySelector("#region-fit").click();
      return;
    }
    const r = locator.getBoundingClientRect(),
      [l, t, w, h] = locatorRect();
    updateSelection(null);
    tip.hidden = true;
    const target = {
      x: l + ((e.clientX - r.left) / r.width) * w,
      y: t + ((e.clientY - r.top) / r.height) * h,
      z: viewport.camera.z,
    };
    if (!transitState.networkWide) {
      const dx = target.x - metU,
        dy = (target.y - metV) / tilt,
        dist = Math.hypot(dx, dy);
      if (dist > regionRadius) {
        target.x = metU + (dx * regionRadius) / dist;
        target.y = metV + (dy * tilt * regionRadius) / dist;
      }
    }
    glide(target);
  };
  stationPicker = document.querySelector("#station-picker");
  for (const [k, group] of Object.entries(transitGroups)) {
    const og = document.createElement("optgroup");
    og.label = group.name;
    for (const [i, s] of networkStations.entries())
      if (s.groups.has(k)) og.append(new Option(s.name, String(i)));
    stationPicker.append(og);
  }
  stationPicker.onchange = () => {
    if (stationPicker.value !== "") {
      visitStationModel(networkStations[Number(stationPicker.value)]);
      stationPicker.value = "";
    }
  };
  recSelect = document.querySelector("#place-picker");
  firstPlace = [...recSelect.children].find(
    (el) =>
      el.tagName === "OPTGROUP" &&
      ![
        "Universidad de Guadalajara",
        "Universidades",
        "Relieve",
        "Huentitán",
        "Calzada Lázaro Cárdenas",
        "Ciudad del Sol",
      ].includes(el.label),
  );
  for (const [k, title] of [
    ["star", "Plazas y parques destacados"],
    ["mall", "Centros comerciales"],
    ["sports", "Deportivos"],
    ["park", "Parques y jardines"],
    ["square", "Plazas públicas"],
  ]) {
    const og = document.createElement("optgroup");
    og.label = title;
    const set = civicSites.filter((s) => (k === "star" ? s.star : s.k === k && !s.star));
    const rank = (s) =>
      ["perla", "centro-sur", "metropolitano", "lopez-mateos", "code-revolucion"].indexOf(s.id);
    set.sort((a, b) =>
      k === "star" && (rank(a) >= 0 || rank(b) >= 0)
        ? (rank(a) < 0 ? 50 : rank(a)) - (rank(b) < 0 ? 50 : rank(b))
        : a.n.localeCompare(b.n, "es"),
    );
    for (const s of set) og.append(new Option(s.n, "rec:" + s.id));
    recSelect.insertBefore(og, firstPlace?.parentNode === recSelect ? firstPlace : null);
  }
  for (const s of civicSites)
    destinations.push({
      name: s.n,
      sub: civicKinds[s.k],
      alias: s.a || "",
      featured: !!s.star,
      go: () => visitCivicSite(s),
    });
  airModeSelect = document.querySelector("#air-mode");
  if (!localRelay) airModeSelect.querySelector("[value=live]").disabled = true;
  selectArchive(0);
  document.querySelector("#boarding-view").onclick = () => seeExchange();
  document.querySelector("#sky-view").onclick = viewSky;
  document.querySelector("#air-follow").onclick = followNearby;
  mapInput.addEventListener("pointerdown", () => (flightState.trackedFlight = null));
  mapInput.addEventListener("wheel", () => (flightState.trackedFlight = null), {
    passive: true,
  });
  mapInput.addEventListener("keydown", () => (flightState.trackedFlight = null));
  document.querySelector("#air-next").onclick = () => {
    selectArchive(archiveIndex + 1);
    viewSky();
  };
  airModeSelect.onchange = () => {
    flightState.airMode = airModeSelect.value;
    clearTimeout(airTimer);
    if (flightState.airMode === "archive") selectArchive(archiveIndex);
    viewSky();
  };
  switchLayer("#plane-layer", (on) => {
    flightState.planesOn = on;
    if (on && flightState.airMode === "live") pollAir();
    else clearTimeout(airTimer);
    if (!on) {
      flightState.skyMode = false;
      updateSkyUI();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearTimeout(airTimer);
    else if (flightState.airMode === "live") pollAir();
  });
  for (const d of scene.districts)
    if (d[0] !== "Ciudad del Sol" || d[1] !== "Zapopan")
      destinations.push({
        name: d[0],
        sub: "Colonia · " + d[1],
        go: () => drawDistrict(d),
      });
  destinations.push(
    {
      name: "Seguir una calandria",
      sub: "Centro Histórico",
      go: () => document.getElementById("carriage-view").click(),
    },
    {
      name: "Subida y bajada de pasajeros",
      sub: "Mi Macro · Andén",
      go: seeExchange,
    },
    {
      name: "Cielo de Guadalajara",
      sub: "Aviones · Vuelos ADS-B",
      go: viewSky,
    },
  );
  document.querySelector("#share-view").onclick = async () => {
    document.getElementById("share-fallback").hidden = true;
    const m = new URLSearchParams();
    m.set(
      "vista",
      [Math.round(viewport.camera.x), Math.round(viewport.camera.y), viewport.camera.z.toFixed(4)].join(","),
    );
    if (flightState.skyMode) {
      m.set("aire", flightState.airMode === "archive" ? "archivo" : "vivo");
      if (flightState.airMode === "archive") {
        const f = airArchive[archiveIndex];
        m.set("vuelo", f.call + "-" + f.pts[0][0]);
        m.set("t", Math.round(archiveTime()));
      }
    } else if (transitState.networkWide) m.set("red", "1");
    shareStory(m);
    const run = platformState.boardingRun;
    if (run) m.set("anden", exchangeKey(run.t, run.slot, run.i));
    if (viewport.selected && !world.event) m.set("lugar", viewport.selected);
    if (trackedCarriage && !trackedCarriage.pending)
      m.set("calandria", [trackedCarriage.i, trackedCarriage.j].join(","));
    if (viewport.moving && (world.event || viewport.selected || run)) {
      m.delete("vista");
      if (run) m.set("escena", "anden");
    }
    const url = new URL(location.href);
    url.hash = m;
    history.replaceState(null, "", url);
    try {
      await navigator.clipboard.writeText(url.href);
      closePanel();
      const stamp = document.getElementById("stamp");
      if (world.event && stamp) {
        stamp.textContent = "Enlace copiado";
        return;
      }
      showTip(
        "Vista copiada",
        location.protocol === "file:"
          ? "Abre el enlace en esta copia del mapa."
          : "Abre el enlace en este mismo servidor.",
      );
    } catch {
      const f = document.querySelector("#share-fallback");
      if (openPane !== "lugares") togglePanel("lugares");
      f.hidden = false;
      f.value = url.href;
      f.focus();
      f.select();
    }
  };
  window.addEventListener("hashchange", () => {
    if (!new URLSearchParams(location.hash.slice(1)).has("universo")) restoreView();
  });
  updateSkyUI();
  if (flightState.airMode === "live") pollAir();
  document.querySelector("#weather-layer").setAttribute("aria-pressed", String(weatherState.weatherOn));
  switchLayer("#weather-layer", (on) => {
    weatherState.weatherOn = on;
    if (on) refreshWeather();
    else clearTimeout(weatherTimer);
    weatherLabel();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearTimeout(weatherTimer);
    else if (weatherState.weatherOn) refreshWeather();
  });
  weatherLabel();
  if (weatherState.weatherOn) refreshWeather();
}

export { closePanel, drawLocator, enterCity, restoreView, stopTour };
