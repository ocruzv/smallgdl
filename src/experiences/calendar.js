// The host may be anywhere. Use the civil date and time in Guadalajara.
const formatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Mexico_City",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  hourCycle: "h23",
});
export function cityTime(now) {
  const { year, month, day, hour, minute } = Object.fromEntries(
    formatter
      .formatToParts(now)
      .filter((p) => p.type !== "literal")
      .map((p) => [p.type, Number(p.value)]),
  );
  return {
    year,
    month,
    day,
    weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay(),
    minutes: hour * 60 + minute,
  };
}
export function eventsAt({ year, month, day, weekday, minutes }) {
  const events = new Set(),
    hour = minutes / 60;
  if (month === 3 || month === 4) events.add("jacarandas");
  if (weekday === 0 && hour >= 8 && hour < 14) events.add("via");
  if (weekday === 0 && hour >= 9 && hour < 17) events.add("pintores");
  if (weekday === 6 && hour >= 9 && hour < 18) events.add("tianguis");
  if (month === 10 && day === 12 && hour >= 6 && hour < 13) events.add("romeria");
  if (year === 2026 && ((month === 11 && day >= 28) || (month === 12 && day <= 6)) && hour >= 9 && hour < 21)
    events.add("fil");
  if (month === 12) events.add("navidad");
  if (hour < 5) events.add("madrugada");
  return events;
}
export function asClock(m) {
  return [Math.floor(m / 60), m % 60].map((v) => String(v).padStart(2, "0")).join(":");
}
export const world = {
  hour: null,
  mode: "auto",
  event: null,
  minutes: 0,
  now: 0,
  events: new Set(),
  night: 0,
  rain: false,
};
let minute = -1;
export function updateTime(now = Date.now()) {
  const m = Math.floor(now / 60000);
  if (m === minute) return false;
  minute = m;
  const time = cityTime(now);
  world.minutes = world.hour ?? time.minutes;
  world.now = now + (world.minutes - time.minutes) * 60000;
  world.events = eventsAt({ ...time, minutes: world.minutes });
  return true;
}
export function setHour(value) {
  world.hour = value;
  minute = -1;
  updateTime();
}
export const isEvent = (id) => world.event?.id === id || (!world.event && world.events.has(id));
export function readNumber(params, key, min, max, fallback = null) {
  const val = params.get(key);
  if (val === null || val.trim() === "") return fallback;
  const n = Number(val);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
}
