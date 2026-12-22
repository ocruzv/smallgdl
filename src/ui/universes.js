import { readManifest, resourceURL } from "../data/resources.js";
import { metroCell, metroCells, roadWidths, tileState } from "../tiles/metropolis.js";
import { clockState, syncPlay } from "../mobility/animation.js";
import * as sound from "../experiences/soundscape.js";
import { background, stopCamera, queueRedraw } from "../core/navigation.js";
import { closePanel, stopTour } from "./explorer.js";

export function initUniverses(scene, illustration) {
  const dialog = document.createElement("dialog");
  dialog.id = "universes";
  dialog.setAttribute("aria-label", "Universos alternativos de Guadalajara");
  document.body.append(dialog);
  const resources = illustration.universes;
  let generation = 0,
    end,
    playing,
    original;
  const host = {
    scene,
    metro: illustration.metro,
    resources,
    sound,
    readManifest,
    resourceURL,
    metroCell,
    roadWidths,
    trim() {
      if (metroCells.size <= 54) return;
      for (const [key, cell] of metroCells) {
        if (cell.frame < tileState.metroTick - 2) metroCells.delete(key);
      }
    },
    beginFrame() {
      tileState.metroTick++;
    },
    invalidate(fn) {
      background.refresh = fn;
    },
  };
  function finish() {
    if (!background.refresh) return;
    generation++;
    background.refresh = null;
    end?.();
    end = null;
    dialog.replaceChildren();
    const listen = document.getElementById("listen");
    listen.setAttribute("aria-pressed", String(sound.enabled));
    listen.textContent = sound.enabled ? "Silenciar" : "Activar sonido";
    clockState.playing = playing;
    if (new URLSearchParams(location.hash.slice(1)).has("universo")) history.replaceState(null, "", original);
    queueRedraw();
    syncPlay();
  }
  async function open(params = new URLSearchParams()) {
    if (!dialog.open) {
      finish();
      original = new URLSearchParams(location.hash.slice(1)).has("universo")
        ? location.href.split("#")[0]
        : location.href;
      stopCamera();
      closePanel();
      stopTour();
      playing = clockState.playing;
      clockState.playing = false;
      syncPlay();
      dialog.showModal();
    }
    end?.();
    end = null;
    background.refresh = () => {};
    const ticket = ++generation;
    dialog.innerHTML =
      '<div class="world-load"><button type="button">← Guadalajara real</button><p role="status">Trazando las manzanas…</p></div>';
    dialog.querySelector("button").onclick = () => dialog.close();
    try {
      const mod = await import(new URL(resourceURL(resources.entry), document.baseURI).href);
      const atlas = await mod.loadAtlas(host);
      if (ticket === generation && dialog.open) end = mod.start(dialog, host, atlas, params);
    } catch (err) {
      if (ticket !== generation || !dialog.open) return;
      console.error(err);
      dialog.innerHTML =
        '<div class="world-load"><p>No se pudo abrir la ciudad alternativa.</p><button>Reintentar</button> <button>Volver al mapa</button></div>';
      const [retry, back] = dialog.querySelectorAll("button");
      retry.onclick = () => open(params);
      back.onclick = () => dialog.close();
    }
  }
  dialog.onclose = () => {
    if (!dialog.open) finish();
  };
  const restore = () => {
    const params = new URLSearchParams(location.hash.slice(1));
    if (params.has("universo")) open(params);
    else if (dialog.open) {
      dialog.close();
      finish();
    }
  };
  window.addEventListener("hashchange", restore, true);
  for (const id of ["enter-worlds", "other-cities"]) document.getElementById(id).onclick = () => open();
  document.addEventListener("campanada", () => open(new URLSearchParams("universo=luna")));
  restore();
}
