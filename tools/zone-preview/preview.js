import { localPoint, plane } from "./projection.js";
const zones = await (await fetch("/zones.json")).json(),
  picker = document.querySelector("select");
const canvas = document.querySelector("canvas"),
  ctx = canvas.getContext("2d"),
  caption = document.querySelector("figcaption");
const entries = new Map(),
  images = new Map();
for (const z of zones) {
  const group = document.createElement("optgroup");
  group.label = z.name;
  for (const p of z.places.filter((p) => p.coordinates)) {
    const option = new Option(p.label || p.short || p.name, p.id);
    entries.set(p.id, { zone: z, place: p });
    group.append(option);
  }
  if (group.children.length) picker.append(group);
}
const requested = new URLSearchParams(location.hash.slice(1)).get("lugar");
if (entries.has(requested)) picker.value = requested;
else if (entries.has("musa")) picker.value = "musa";
function picture(zone, asset) {
  const url = "/zones/" + zone.id + "/" + asset.file;
  if (!images.has(url)) {
    const img = new Image();
    images.set(url, img);
    img.onload = draw;
    img.src = url;
  }
  const img = images.get(url);
  return img.naturalWidth ? img : null;
}
function draw() {
  const entry = entries.get(picker.value);
  if (!entry) return;
  const { zone, place } = entry,
    { width: w, height: h } = canvas.getBoundingClientRect(),
    d = Math.min(2, devicePixelRatio);
  if (!w || !h) return;
  canvas.width = Math.round(w * d);
  canvas.height = Math.round(h * d);
  const centre = plane(localPoint(place.coordinates));
  const outlines = (place.sectors || (place.ring ? [place.ring] : [])).map((ring) =>
    ring.map((c) => plane(localPoint(c))),
  );
  const vertices = outlines.flat();
  const room = place.art?.plate;
  const xs = [centre[0] - 24, centre[0] + 24, ...vertices.map((p) => p[0])],
    ys = [centre[1] - 18, centre[1] + 18, ...vertices.map((p) => p[1])];
  if (room) {
    xs.push(room[0], room[0] + room[2]);
    ys.push(room[1], room[1] + room[3]);
  }
  const l = Math.min(...xs),
    r = Math.max(...xs),
    t = Math.min(...ys),
    b = Math.max(...ys),
    z = Math.min(6, (w * 0.8) / (r - l), (h * 0.76) / (b - t));
  ctx.setTransform(d * z, 0, 0, d * z, d * (w / 2 - ((l + r) * z) / 2), d * (h / 2 - ((t + b) * z) / 2));
  if (zone.ground) {
    const img = picture(zone, zone.ground);
    if (img) {
      const [west, south, east, north] = zone.ground.bbox;
      const [u, v] = plane(localPoint([west, north])),
        [eu, ev] = plane(localPoint([east, north])),
        [su, sv] = plane(localPoint([west, south]));
      ctx.save();
      ctx.transform(
        (eu - u) / img.width,
        (ev - v) / img.width,
        (su - u) / img.height,
        (sv - v) / img.height,
        u,
        v,
      );
      ctx.drawImage(img, 0, 0);
      ctx.restore();
    }
  }
  for (const outline of outlines) {
    ctx.beginPath();
    outline.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = "#5b8c6b55";
    ctx.fill();
    ctx.strokeStyle = "#526453";
    ctx.lineWidth = 1.5 / z;
    ctx.stroke();
  }
  const art = place.art && picture(zone, place.art);
  if (art) ctx.drawImage(art, ...room);
  else {
    ctx.fillStyle = "#923f29";
    ctx.beginPath();
    ctx.arc(...centre, 5 / z, 0, Math.PI * 2);
    ctx.fill();
  }
  caption.textContent = [
    zone.name,
    place.coordinates.map((c) => c.toFixed(5)).join(", "),
    place.art?.credit,
    zone.ground?.credit,
  ]
    .filter(Boolean)
    .join(" · ");
}
picker.onchange = () => {
  history.replaceState(null, "", "#lugar=" + picker.value);
  draw();
};
new ResizeObserver(draw).observe(canvas);
draw();
