import {
  readTraffic,
  setTrafficItems,
  trafficDemo,
  trafficLonScale,
  trafficStyles,
} from "../mobility/traffic.js";
import { bringMapIntoView, glide, showTip, updateSelection } from "../core/navigation.js";
import { clamp, plane, tip, viewport } from "../core/viewport.js";
import { closePanel, enterCity, stopTour } from "./explorer.js";
import { highEnoughToSee, metroOrigin, regionRadius } from "../tiles/metropolis.js";
import { streetPoint } from "../mobility/road-vehicles.js";

let trafficPanel;
let trafficMode;
let trafficStatus;
let trafficKey;
let trafficForm;
let trafficCredit;
const refreshMs = 120000;
let trafficSecret = "";
let trafficRequest = null;
let trafficTimer = 0;
let lastTrafficTime = 0;
let trafficRetryAt = 0;
function trafficDetail(item) {
  const delay = item.delay >= 60 ? " · " + Math.round(item.delay / 60) + " min de demora" : "";
  return trafficStyles[item.level].label + delay;
}
function showTrafficTip(item) {
  showTip(item.name, trafficDetail(item) + " · " + (trafficMode.value === "demo" ? "Ejemplo" : "TomTom"));
  tip.firstElementChild.dataset.traffic = item.id;
}
function focusTraffic(item) {
  closePanel();
  stopTour();
  enterCity();
  let p = item.point;
  if (!p) {
    const tr = item.runs.reduce((a, b) => (a.total > b.total ? a : b));
    let best = -Infinity;
    for (let i = 1; i < 20; i++) {
      const d = (tr.total * i) / 20;
      const visible = [-24, -12, 0, 12, 24].reduce(
        (score, offset) =>
          score + Number(highEnoughToSee(streetPoint(tr, clamp(d + offset, 0, tr.total)).p, 1.8)),
        0,
      );
      const score = visible - Math.abs(i - 10) * 0.06;
      if (score > best) {
        best = score;
        p = streetPoint(tr, d).p;
      }
    }
  }
  updateSelection(null);
  trafficPanel.open = false;
  const [x, y] = plane(p);
  glide({
    x,
    y: y - 8,
    z: viewport.width < 550 ? 2.85 : 3.4,
  });
  showTrafficTip(item);
  bringMapIntoView();
}
function trafficState(label, message, items) {
  document.querySelector("#traffic-label").textContent = label;
  trafficStatus.textContent = message;
  if (items === undefined) return;
  const previousId = tip.hidden ? undefined : tip.firstElementChild?.dataset.traffic;
  if (previousId !== undefined) {
    const same = items.find((item) => item.id === previousId);
    if (same) showTrafficTip(same);
    else tip.hidden = true;
  }
  setTrafficItems(items);
  const list = document.querySelector("#traffic-reports");
  list.replaceChildren();
  for (const item of items.slice(0, 5)) {
    const li = document.createElement("li"),
      button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", "Ver " + item.name + " · " + trafficDetail(item));
    const swatch = document.createElement("span");
    swatch.className = "traffic-stroke";
    swatch.style.background = trafficStyles[item.level].color;
    const text = document.createElement("span");
    text.className = "traffic-report-text";
    text.textContent = item.name;
    const note = document.createElement("small");
    note.textContent = trafficDetail(item);
    text.append(note);
    const arrow = document.createElement("span");
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "↗";
    button.append(swatch, text, arrow);
    button.addEventListener("click", () => focusTraffic(item));
    li.append(button);
    list.append(li);
  }
}
function stopTrafficRequest() {
  clearTimeout(trafficTimer);
  trafficRequest?.abort();
  trafficRequest = null;
}
function scheduleTraffic(ms) {
  clearTimeout(trafficTimer);
  if (trafficMode.value === "live" && trafficSecret && !document.hidden)
    trafficTimer = setTimeout(refreshTraffic, ms);
}
function trafficUrl() {
  const url = new URL("https://api.tomtom.com/traffic/services/5/incidentDetails");
  const x = metroOrigin[0],
    y = metroOrigin[1],
    r = regionRadius;
  const bounds = [
    (x - r) / trafficLonScale - 103.3429,
    (y - r) / 110700 + 20.6768,
    (x + r) / trafficLonScale - 103.3429,
    (y + r) / 110700 + 20.6768,
  ];
  // Retain the session credential only while the user has live mode selected.
  url.search = new URLSearchParams({
    key: trafficSecret,
    bbox: bounds.join(","),
    categoryFilter: "6",
    timeValidityFilter: "present",
    language: "es-ES",
    fields:
      "{incidents{geometry{type,coordinates},properties{id,iconCategory,magnitudeOfDelay,from,to,delay,timeValidity,endTime}}}",
  });
  return url;
}
async function refreshTraffic() {
  if (trafficRequest || !trafficSecret || document.hidden || trafficMode.value !== "live") return;
  if (Date.now() < trafficRetryAt) {
    scheduleTraffic(trafficRetryAt - Date.now());
    return;
  }
  const req = new AbortController();
  trafficRequest = req;
  const timeout = setTimeout(() => req.abort(), 14000);
  if (!lastTrafficTime || Date.now() - lastTrafficTime > 2 * refreshMs)
    trafficState("Consultando", "Buscando embotellamientos en los 10 km del mapa…", []);
  let retry = refreshMs;
  try {
    const response = await fetch(trafficUrl(), {
      signal: req.signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
    });
    if (req !== trafficRequest) return;
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        trafficSecret = "";
        trafficForm.hidden = false;
        trafficState("Sin acceso", "TomTom rechazó la clave. Revisa que tenga acceso a Traffic API.", []);
        return;
      }
      if (response.status === 429) {
        const raw = response.headers.get("Retry-After"),
          secs = Number(raw);
        const delay = Number.isFinite(secs) ? secs * 1000 : Date.parse(raw) - Date.now();
        retry = Math.max(refreshMs, Number.isFinite(delay) ? delay : 0);
        trafficRetryAt = Date.now() + retry;
        trafficState(
          "En espera",
          "TomTom alcanzó el límite de consultas. Reintentaremos cuando esté disponible.",
          [],
        );
        return;
      }
      throw new Error("service");
    }
    const payload = await response.json();
    if (req !== trafficRequest) return;
    if (!Array.isArray(payload.incidents)) throw new Error("schema");
    const items = readTraffic(payload.incidents);
    lastTrafficTime = Date.now();
    const at = new Intl.DateTimeFormat("es-MX", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Mexico_City",
    }).format(lastTrafficTime);
    const count = items.length === 1 ? "1 reporte" : items.length + " reportes";
    const text = items.length
      ? count + " en los 10 km del mapa."
      : "Sin embotellamientos reportados en los 10 km del mapa.";
    trafficState("En vivo", text + " Consulta de las " + at + ".", items);
  } catch {
    if (req === trafficRequest)
      trafficState("Sin señal", "No se pudo consultar TomTom. Se intentará de nuevo en dos minutos.", []);
  } finally {
    clearTimeout(timeout);
    if (req === trafficRequest) {
      trafficRequest = null;
      scheduleTraffic(retry);
    }
  }
}
function changeTrafficMode() {
  stopTrafficRequest();
  trafficSecret = "";
  trafficKey.value = "";
  lastTrafficTime = 0;
  trafficRetryAt = 0;
  const mode = trafficMode.value;
  trafficForm.hidden = mode !== "live";
  trafficCredit.hidden = mode !== "live";
  document.querySelector("#traffic-attribution").hidden = mode !== "live";
  if (mode === "demo")
    trafficState("Ejemplo", "Elige una calle para ver las filas de autos.", readTraffic(trafficDemo, true));
  else if (mode === "off") trafficState("Oculto", "La capa de tráfico está oculta.", []);
  else trafficState("Conectar", "La clave se usa solo en esta pestaña.", []);
}

export function initTrafficPanelState() {
  trafficPanel = document.querySelector("#traffic-panel");
  trafficMode = document.querySelector("#traffic-mode");
  trafficStatus = document.querySelector("#traffic-status");
  trafficKey = document.querySelector("#traffic-key");
  trafficForm = document.querySelector("#traffic-connect");
  trafficCredit = document.querySelector("#traffic-credit");
  trafficMode.addEventListener("change", changeTrafficMode);
  trafficForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const key = trafficKey.value.trim();
    if (!key) return;
    stopTrafficRequest();
    trafficSecret = key;
    trafficKey.value = "";
    trafficForm.hidden = true;
    refreshTraffic();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopTrafficRequest();
      return;
    }
    if (trafficMode.value === "live" && trafficSecret) {
      const due = Math.max(0, lastTrafficTime + refreshMs - Date.now());
      if (!due) refreshTraffic();
      else scheduleTraffic(due);
    }
  });
  window.addEventListener("offline", () => {
    if (trafficMode.value === "live" && trafficSecret) {
      stopTrafficRequest();
      lastTrafficTime = 0;
      trafficState("Sin señal", "Sin conexión. Los reportes se actualizarán al volver a conectarte.", []);
    }
  });
  window.addEventListener("online", () => {
    if (trafficMode.value === "live" && trafficSecret) refreshTraffic();
  });
  document.addEventListener("pointerdown", (event) => {
    if (trafficPanel.open && !trafficPanel.contains(event.target)) trafficPanel.open = false;
  });
  trafficPanel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      trafficPanel.open = false;
      trafficPanel.querySelector("summary").focus();
      event.stopPropagation();
    }
  });
  changeTrafficMode();
}

export { focusTraffic, showTrafficTip, trafficPanel };
