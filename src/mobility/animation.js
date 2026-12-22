import { busLayer, motion, viewport } from "../core/viewport.js";
import { screenTransform } from "../render/geometry.js";
import { world, isEvent } from "../experiences/calendar.js";
import { drawExperiences } from "../experiences/engine.js";
import { soundscape, syncAudio } from "../experiences/soundscape.js";
import { tickTour } from "../ui/explorer.js";
import { metroClip } from "../tiles/metropolis.js";
import { animateFootTraffic } from "./pedestrians.js";
import { animateStreets } from "./road-vehicles.js";
import { drawTransitVehicles } from "./transit.js";
import { drawAircraft } from "../sky/flights.js";
import { drawWeather, updateWeather } from "../sky/weather.js";
import { arrivalState } from "../core/arrival.js";
import { followCarriage, gestureTimer, scenePaintTime } from "../core/navigation.js";

const clockState = {
  playing: undefined,
  multiplier: undefined,
  drawnBuses: undefined,
};

let elapsed = 0;
let lastTime = 0;
let animation = 0;
let frameTimer = 0;
let nextFrame = 0;
export function seek(seconds) {
  elapsed = seconds;
  lastTime = 0;
}
function drawVehicles(fromMap = false) {
  if (arrivalState.arrivalFlight) return;
  if (!fromMap) updateWeather();
  // A static painted neighbourhood needs no overlay work between map renders.
  if (
    !fromMap &&
    viewport.plate &&
    !world.rain &&
    !world.event &&
    viewport.plate !== "santa-tere" &&
    viewport.plate !== "nueve-esquinas" &&
    !(viewport.plate === "chapalita" && isEvent("pintores"))
  ) {
    soundscape(elapsed);
    return;
  }
  screenTransform(busLayer);
  busLayer.clearRect(0, 0, viewport.width, viewport.height);
  if (!viewport.plate && !viewport.fastTransit) {
    busLayer.save();
    metroClip(busLayer);
    animateFootTraffic();
    animateStreets();
    busLayer.restore();
    drawTransitVehicles();
    drawAircraft();
  }
  drawWeather();
  drawExperiences();
  soundscape(elapsed);
}
function tick(now) {
  animation = 0;
  if (!clockState.playing || document.hidden) return;
  if (lastTime) elapsed += Math.min((now - lastTime) / 1000, 0.25) * clockState.multiplier;
  lastTime = now;
  tickTour();
  followCarriage();
  // A camera render paints its own overlay in this frame.
  if (!gestureTimer && !viewport.staticFrame && scenePaintTime !== now) drawVehicles();
  const interval = 1000 / (viewport.camera.z < 0.31 ? 12 : 30);
  nextFrame += interval;
  if (nextFrame <= now) nextFrame = now + interval;
  frameTimer = setTimeout(
    () => {
      frameTimer = 0;
      if (clockState.playing && !document.hidden) animation = requestAnimationFrame(tick);
    },
    Math.max(0, nextFrame - performance.now() - 7),
  );
}
function syncPlay() {
  syncAudio();
  const play = document.querySelector("#play");
  play.querySelector("use").setAttribute("href", clockState.playing ? "#icon-pause" : "#icon-play");
  play.querySelector("span").textContent = clockState.playing ? "Pausar" : "Reproducir";
  play.title = clockState.playing ? "Pausar" : "Reproducir";
  play.setAttribute("aria-label", play.title);
  clearTimeout(frameTimer);
  cancelAnimationFrame(animation);
  frameTimer = animation = lastTime = 0;
  if (clockState.playing && !document.hidden) {
    nextFrame = performance.now();
    animation = requestAnimationFrame(tick);
  }
}

export function initClockState() {
  clockState.playing = !motion.matches;
  clockState.multiplier = 1;
  clockState.drawnBuses = [];
  document.addEventListener("visibilitychange", syncPlay);
}

export { clockState, drawVehicles, elapsed, syncPlay };
