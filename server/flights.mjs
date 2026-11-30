const provider = "https://api.adsb.lol/v2/lat/20.55/lon/-103.32/dist/40";
const airlines =
  /^(AMX|VOI|VIV|SLI|UAL|AAL|SKW|DAL|ASA|JBU|FDX|UPS|GTI|DHK|CLX|CPA|AFR|IBE|FFT|CMP|SWA|QTR|ANA|ACA|WJA|BAW|TSU)[0-9]/;
let current;
let nextPoll = 0,
  today = "",
  count = 0;
async function refresh(now) {
  nextPoll = now + 60;
  count++;
  try {
    const response = await fetch(provider, {
      signal: AbortSignal.timeout(7e3),
      headers: { Accept: "application/json", "User-Agent": "GuadalajaraAtlas/1.0" },
    });
    if (!response.ok) {
      if (response.status === 429)
        nextPoll = now + Math.max(120, Number(response.headers.get("Retry-After")) || 300);
      return;
    }
    const data = await response.json();
    const stamp = data.now / 1e3;
    if (!Number.isFinite(stamp) || Math.abs(stamp - now) > 160 || !Array.isArray(data.ac)) return;
    const aircraft = [];
    for (const v of data.ac) {
      const call = String(v.flight || "").trim();
      const coords = [v.lon, v.lat, v.alt_baro, v.gs, v.track];
      const age = v.seen_pos;
      if (
        !airlines.test(call) ||
        typeof age !== "number" ||
        !(age >= 0 && age <= 40) ||
        !coords.every((x) => typeof x === "number" && Number.isFinite(x))
      )
        continue;
      aircraft.push([call, String(v.t || ""), Math.round(stamp - age), ...coords]);
    }
    current = { time: Math.round(stamp), aircraft };
  } catch {}
}
async function flightFeed() {
  const now = Date.now() / 1e3;
  const date = /* @__PURE__ */ new Date().toISOString().slice(0, 10);
  if (date !== today) {
    count = 0;
    today = date;
  }
  if (now >= nextPoll && count < 460) await refresh(now);
  if (!current || now - current.time >= 160)
    return Response.json(
      { error: "Sin lectura reciente" },
      { status: 200, headers: { "Cache-Control": "no-store", "Retry-After": "60" } },
    );
  const ttl = Math.max(1, Math.min(55, Math.floor(159 - (now - current.time))));
  const result = Response.json(current, { headers: { "Cache-Control": "public, max-age=" + ttl } });
  return result;
}
export { flightFeed };
