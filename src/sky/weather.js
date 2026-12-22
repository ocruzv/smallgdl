import { world, updateTime, isEvent } from "../experiences/calendar.js";
import { lightCity } from "../experiences/centro.js";
import { flightState } from "./flights.js";
import { queueRedraw } from "../core/navigation.js";
import { busLayer, clamp, plane, viewport } from "../core/viewport.js";
import { elapsed } from "../mobility/animation.js";

const weatherState = {
  weatherOn: undefined,
};

const weatherURL =
  "https://api.open-meteo.com/v1/forecast?latitude=20.6768&longitude=-103.347&current=temperature_2m,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,is_day&timeformat=unixtime";
let skyWeather = null;
let weatherTimer = 0;
let fetchingWeather = false;
let weatherFailure = false;
function localSun(now) {
  const d = new Date(now),
    start = Date.UTC(d.getUTCFullYear(), 0, 0),
    n = (now - start) / 86400000;
  const gamma = ((2 * Math.PI) / 365) * (n - 1),
    rad = Math.PI / 180,
    lat = 20.6768 * rad;
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);
  const e =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));
  const minutes = d.getUTCHours() * 60 + d.getUTCMinutes() + e - 103.347 * 4;
  return (
    Math.asin(
      Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos((minutes / 4 - 180) * rad),
    ) / rad
  );
}
function weatherLabel() {
  const el = document.querySelector("#weather-status");
  if (!el) return;
  el.hidden = !weatherState.weatherOn;
  const fresh = skyWeather && Math.abs(Date.now() / 1000 - skyWeather.time) < 3600;
  if (!fresh) {
    el.textContent = weatherFailure ? "Sin datos recientes" : "Consultando el tiempo…";
    return;
  }
  const w = skyWeather,
    c = w.weather_code;
  const desc =
    c >= 95
      ? "Tormenta"
      : c >= 51 && c <= 82
        ? "Lluvia"
        : c === 45 || c === 48
          ? "Niebla"
          : w.cloud_cover >= 80
            ? "Cubierto"
            : w.cloud_cover >= 30
              ? "Parcialmente nublado"
              : "Despejado";
  el.textContent =
    Math.round(w.temperature_2m) +
    " °C · " +
    desc +
    " · " +
    new Date(w.time * 1000).toLocaleTimeString("es-MX", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Mexico_City",
    });
}
async function refreshWeather() {
  clearTimeout(weatherTimer);
  if (fetchingWeather || !weatherState.weatherOn || document.hidden) return;
  fetchingWeather = true;
  try {
    const r = await fetch(weatherURL, {
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw Error();
    const w = (await r.json()).current;
    if (
      !w ||
      ![
        "time",
        "temperature_2m",
        "cloud_cover",
        "precipitation",
        "wind_direction_10m",
        "wind_speed_10m",
        "weather_code",
      ].every((k) => Number.isFinite(w[k])) ||
      Math.abs(Date.now() / 1000 - w.time) > 3600
    )
      throw Error();
    skyWeather = w;
    weatherFailure = false;
  } catch {
    weatherFailure = true;
  } finally {
    fetchingWeather = false;
    weatherLabel();
    queueRedraw();
    if (weatherState.weatherOn && !document.hidden)
      weatherTimer = setTimeout(refreshWeather, weatherFailure ? 180000 : 900000);
  }
}
let sunMinute = -1;
let sunElevation = 0;
export function updateWeather() {
  const changed = updateTime();
  if (changed) queueRedraw();
  const now = Date.now(),
    w = skyWeather;
  const live =
    world.event?.id !== "tormenta" &&
    weatherState.weatherOn &&
    w &&
    Math.abs(now / 1000 - w.time) < 3600 &&
    !(flightState.airMode === "archive" && flightState.skyMode);
  const minute = Math.floor(world.now / 60000);
  if (minute !== sunMinute) {
    sunElevation = localSun(world.now);
    sunMinute = minute;
  }
  const e = world.event,
    age = e ? elapsed - e.start : 0;
  const dim = e?.id === "campanas" && e.count >= 2 ? clamp(age, 0, 1) * clamp(12 - age, 0, 1) : 0;
  const night = ["madrugada", "puente", "partido", "antenas", "navidad", "ovni"].includes(e?.id);
  world.night = Math.max(dim, night ? 1 : clamp((4 - sunElevation) / 13, 0, 1));
  world.dusk = clamp(1 - Math.abs(sunElevation - 3) / 11, 0, 1) * (1 - world.night);
  world.rain =
    world.mode === "rain" || isEvent("tormenta") || (world.mode === "auto" && live && w.precipitation > 0.02);
  world.weather = world.mode === "auto" && live ? w : null;
}
function drawWeather() {
  const ctx = busLayer,
    night = world.night,
    dusk = world.dusk;
  const w = world.weather || {
    cloud_cover: world.rain ? 100 : 0,
    wind_direction_10m: 75,
    wind_speed_10m: 19,
    precipitation: 4,
  };
  if (!night && !dusk && !w.cloud_cover && !world.rain) return;
  ctx.save();
  if (w.cloud_cover > 0) {
    ctx.fillStyle = "rgba(72,92,109," + (0.095 * w.cloud_cover) / 100 + ")";
    ctx.fillRect(0, 0, viewport.width, viewport.height);
  }
  if (dusk) {
    ctx.fillStyle = "rgba(210,142,89," + dusk * 0.15 + ")";
    ctx.fillRect(0, 0, viewport.width, viewport.height);
  }
  if (night) {
    ctx.fillStyle = "rgba(24,36,73," + night * 0.6 + ")";
    ctx.fillRect(0, 0, viewport.width, viewport.height);
  }
  lightCity();
  if (world.rain && viewport.camera.z > 0.12) {
    const count = Math.min(
      110,
      Math.round(
        ((viewport.width * viewport.height) / 10000) * clamp(0.38 + w.precipitation * 0.22, 0.38, 1.4),
      ),
    );
    const angle = (w.wind_direction_10m * Math.PI) / 180,
      [dx] = plane([-Math.sin(angle), -Math.cos(angle)]),
      wind = clamp(w.wind_speed_10m / 40, 0, 0.85) * dx;
    ctx.strokeStyle = night ? "#dbe9ff66" : "#e7eeeb80";
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    for (let i = 1; i <= count; i++) {
      const speed = 105 + ((i * 17) % 63),
        yy = elapsed * speed + i * 137.31,
        period = viewport.height + 22;
      const y = (yy % period) - 11,
        x =
          ((((i * 173.32 + yy * wind) % (viewport.width + 24)) + viewport.width + 24) % (viewport.width + 24)) -
          12;
      ctx.moveTo(x, y);
      ctx.lineTo(x + wind * 6, y + 5 + (i % 4));
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function initWeatherState() {
  weatherState.weatherOn = /^https?:$/.test(location.protocol);
}

export { drawWeather, refreshWeather, weatherLabel, weatherState, weatherTimer };
