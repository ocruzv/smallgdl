import { plane } from "../core/projection.js";
import { rand, hash, dist, mix, clamp, district, districts, crypt, plaza } from "./model.js";
import { line, spot, tramTrack, boatTrack, onBridge, hitMap } from "./paint.js";
const names = [
  "Lupita",
  "Don Chuy",
  "Nora",
  "Toño",
  "Ximena",
  "Beto",
  "Carmen",
  "Memo",
  "Rosita",
  "Sofía",
  "Fer",
  "Mago",
  "Ana",
  "Ramiro",
  "Quique",
  "Ema",
];
const jobs = [
  "barista",
  "jubilado",
  "estudiante",
  "taquero",
  "artesana",
  "florista",
  "médica",
  "músico",
  "librera",
  "panadera",
  "guía",
  "pintora",
];
const routes = [
  [
    [-276, 221],
    [-249, 202],
    [-247, 186],
  ],
  [
    [-298, 236],
    [-271, 215],
    [-253, 197],
    [-238, 170],
    [-211, 161],
  ],
  [
    [-218, 165],
    [-253, 196],
    [-275, 220],
    [-254, 245],
  ],
  [
    [-384, 255],
    [-349, 238],
    [-306, 219],
    [-277, 201],
  ],
];
export const locals = routes.map((path, i) => ({
  name: names[i],
  job: jobs[i],
  path,
  id: i,
  area: "Centro",
  start: [8, 7, 7, 19][i],
  end: [18, 21, 16, 24][i],
}));
export const gas = { id: "gas", name: "El gas", job: "camión repartidor", path: tramTrack };
const rail = { id: "rail", name: "El último tranvía", job: "vuelta por el Centro", path: tramTrack };
const monorail = { ...rail, name: "Monorriel 2077" };
const boat = { id: "boat", name: "La Perla", job: "paseo por el río", path: boatTrack };
export const transport = (id) =>
  id === "rio" ? boat : id === "futuro" ? monorail : id === "tranvia" ? rail : gas;
export function passengers(routes, seed) {
  const actors = [];
  for (const { a, b, walk, width } of routes) {
    const id = hash(hash(seed, a[0] * 16, a[1] * 16), b[0] * 16, b[1] * 16),
      r = rand(id);
    const length = dist(a, b);
    const normal = [(a[1] - b[1]) / length, (b[0] - a[0]) / length];
    const area = districts[district(a)][0];
    for (let i = 0; i < Math.min(walk ? 8 : 4, Math.ceil(length / (walk ? 10 : 26))); i++) {
      const side = (i % 2 ? -1 : 1) * (walk ? r() * 1.4 : width * 0.4);
      const path = [a, b].map((p) => p.map((v, j) => v + normal[j] * side));
      actors.push({
        id: hash(id, i, 44) + 10,
        name: names[Math.floor(r() * names.length)],
        job: jobs[Math.floor(r() * jobs.length)],
        path,
        area,
        start: 6 + Math.floor(6 * r()),
        end: 16 + Math.floor(8 * r()),
      });
    }
  }
  return actors;
}
const routesByLength = new WeakMap();
function ride(path, progress) {
  let d = routesByLength.get(path);
  if (!d) {
    d = [0];
    for (let i = 1; i < path.length; i++) d.push(d[i - 1] + dist(path[i - 1], path[i]));
    routesByLength.set(path, d);
  }
  const distance = clamp(progress) * d.at(-1);
  let i = 1;
  while (d[i] < distance && i < d.length - 1) i++;
  return mix(path[i - 1], path[i], (distance - d[i - 1]) / (d[i] - d[i - 1] || 1));
}
export function activity(person, state) {
  const { minutes: m, rain, saved } = state;
  const { id, start, end, path } = person;
  const ping = (t) => 1 - Math.abs((t % 2) - 1);
  let f, action;
  if (typeof id === "string") {
    const base = id === "boat" ? 0.43 : 0.21;
    f = ping(state.time / (id === "boat" ? 126 : id === "rail" ? 28 : 32) + base);
    action = person.job;
  } else if (rain && m >= start * 60 - 35 && m < end * 60 + 35) {
    f = 0.96;
    action = "se refugia bajo un portal";
  } else if (m < start * 60 - 35 || m >= end * 60 + 35) {
    f = 0;
    action = "en casa";
  } else if (m < start * 60) {
    f = 1 - (start * 60 - m) / 35;
    action = id === 2 ? "corre al tren" : "va al trabajo";
  } else if (m >= end * 60) {
    f = 1 - (m - end * 60) / 35;
    action = "regresa a casa";
  } else {
    f = 0.8 + 0.2 * ping(state.time / 12 + (id % 21));
    action =
      id === 0 && saved.cafe
        ? "sirve café de olla"
        : id === 0
          ? "sueña con abrir un café"
          : id === 1
            ? "pasea a su perro"
            : id === 2
              ? "va al tren"
              : id === 3
                ? "vende tacos al pastor"
                : "en el trabajo";
    if (id === 1 || id === 2 || id > 3) f = ping(state.time / (id === 2 ? 17 : 36) + (id % 97) + m / 120);
  }
  const p = ride(path, f);
  if (id === "rail" && state.id === "futuro") p[1] -= 14;
  if (typeof id === "string") {
    const a = ride(path, f - 0.045),
      b = ride(path, f + 0.045);
    return { p, action, angle: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  }
  return { p, action };
}
export const tortas = [
  [-274, 176],
  [-388, 231],
  [-211, 96],
  [-329, 323],
  [-452, 124],
  [-133, 187],
  [-248, 289],
];
function sandwich(c, x, y, w) {
  spot(c, x, y, w, w * 0.54, "#853021");
  spot(c, x, y - 0.15 * w, w * 0.98, w * 0.43, "#fac459");
  spot(c, x, y, w * 0.99, w * 0.17, "#d23513");
  spot(c, x, y - 0.3 * w, w * 0.91, w * 0.28, "#eca445");
  for (const d of [-1, 0, 1])
    line(
      c,
      [
        [x + w * d * 0.4, y - w * 0.51],
        [x + w * (d * 0.4 - 0.17), y - w * 0.26],
      ],
      "#ffe8a3",
      w * 0.11,
    );
}
function dog(c, x, y, t) {
  spot(c, x, y, 1.6, 0.39, "#3627216e");
  for (const s of [-1, 1])
    line(
      c,
      [
        [x + s * 0.8, y - 0.85],
        [x + s * 0.8 + Math.sin(t * 8) * 0.28, y],
      ],
      "#603d27",
      0.38,
    );
  spot(c, x, y - 1, 1.3, 0.55, "#ab5b27");
  spot(c, x + 1.1, y - 1.65, 0.6, 0.59, "#e5ac66");
  spot(c, x + 0.8, y - 1.5, 0.32, 0.56, "#653519");
  line(
    c,
    [
      [x - 1, y - 1],
      [x - 1.6, y - 2 + Math.sin(t * 9) * 0.38],
    ],
    "#88501d",
    0.34,
  );
}
function vehicle(c, who, p, angle, state) {
  const [x, y] = p;
  c.save();
  c.translate(x, y);
  if (who === boat) {
    c.rotate(angle);
    spot(c, 0, 0, 6.6, 2.23, "#eff7c3");
    spot(c, 0, 0, 6, 1.82, "#8a4028");
    spot(c, 0, 0, 4.6, 1.26, "#dfbd78");
    for (let j = -1; j <= 1; j++) spot(c, j * 2, 0, 0.74, 0.78, "#5c3c2f");
  } else {
    c.transform(Math.cos(angle), Math.sin(angle), 0, 1, 0, 0);
    const truck = who === gas,
      futuristic = state.id === "futuro";
    const length = truck ? 10 : 15;
    spot(c, 0, 0, length * 0.61, 1.34, "#33211666");
    for (const d of [-1, 1]) spot(c, d * length * 0.34, 0, 1, 1, "#302625");
    c.fillStyle = truck ? "#1698af" : futuristic ? "#80ddff" : "#b63520";
    c.fillRect(-length / 2, -4, length, 3.83);
    c.fillStyle = futuristic ? "#cc52d3" : "#ffeac1";
    c.fillRect(-length / 2, -4.55, length, 1.05);
    if (!truck) {
      c.fillStyle = futuristic ? "#00efff" : "#f6cd88";
      c.fillRect(-length / 2, -1.3, length, 0.42);
      for (const side of [-1, 1]) spot(c, side * (length / 2 - 0.5), -0.8, 0.4, 0.38, "#fff7b1");
    }
    c.fillStyle = "#303740";
    for (let i = 1; i < length - 1; i += 2) c.fillRect(i - length / 2, -3.65, 1.56, 1.98);
    if (truck) {
      c.fillStyle = "#ffecd0";
      c.fillRect(-5, -5, 7, 4);
      c.font = "bold 2.6px sans-serif";
      c.fillStyle = "#215777";
      c.fillText("GAS", -4.3, -2);
    } else
      line(
        c,
        [
          [0, -4.6],
          [-2, -6.9],
          [1, -6.9],
        ],
        "#443934",
        0.36,
      );
  }
  c.restore();
}
export function drawLife(c, batch, state, cam, view, frame, host) {
  const { time: t, minutes: m, following, saved, id } = state,
    { w, h } = view,
    z = cam.z;
  const x0 = w / 2 - cam.x * z,
    y0 = h / 2 - cam.y * z;
  const visible = ([x, y]) => Math.abs(x - cam.x) < w / (2 * z) + 8 && Math.abs(y - cam.y) < h / (2 * z) + 8;
  const hits = [],
    here = [cam.x, cam.y];
  const markers = [];
  function actor(p, i, big = false, still = false) {
    const x = x0 + p[0] * z,
      y = y0 + p[1] * z;
    batch.add(
      x,
      y,
      Math.max(big ? 9 : 4, z * (big ? 4 : 2.7)),
      (i % 6) + (still ? 0 : Math.floor(t * 5 + i) % 2) * 6,
    );
  }
  if (state.progress > 12) {
    const npc = id === "infinita" ? [] : [...locals];
    const seen = new Set();
    if (following && typeof following.id === "number") npc.unshift(following);
    for (const person of npc.concat(frame.people)) {
      if (seen.size > 165 || seen.has(person.id)) continue;
      const { p, action } = activity(person, state),
        [x, y] = p;
      if (!visible(p)) continue;
      if (person.id > 3 && following?.id !== person.id && hitMap(frame.pick, frame.hits, x, y - 1, 0, true))
        continue;
      seen.add(person.id);
      actor(p, person.id, person.id < 4 || person.id === following?.id, action === "en casa" || state.rain);
      hits.push({ kind: "person", p, person });
      if (person.id === 1 && action === "pasea a su perro") markers.push(() => dog(c, x + 2.2, y, t));
      if (person.id === 3 && action === "vende tacos al pastor")
        markers.push(() => {
          spot(c, x + 3, y - 1, 2, 1, "#f5be72");
          spot(c, x + 3, y - 3, 1.3, 1.8, "#af351a");
        });
      if (state.rain) markers.push(() => spot(c, x, y - 2.9, 1.25, 0.56, "#ce5b38"));
    }
    if (id !== "infinita") {
      const transit = transport(id);
      for (const who of transit === gas ? [gas] : [gas, transit]) {
        const { p, angle } = activity(who, state);
        if (!visible(p) || (who === boat && onBridge(p) && following !== who)) continue;
        if (who === gas && ["origen", "tranvia", "futuro"].includes(id) && following !== gas) continue;
        const obstacle = hitMap(frame.pick, frame.hits, p[0], p[1] - 1, 0, true);
        if (obstacle?.kind === "house" && following !== who && id !== "futuro") continue;
        markers.push(() => vehicle(c, who, p, angle, state));
        hits.push({ kind: "person", p, person: who });
        if (who === rail && id === "tranvia" && t > state.nextChime) {
          state.nextChime = t + 15;
          host.sound.note(1175, 1.1, 0.1, 0);
          host.sound.note(1175, 1.1, 0.1, 0, 0.35);
        }
        if (who === gas && t > state.nextGas) {
          state.nextGas = t + 12;
          for (const [j, f] of [392, 523, 659, 523, 392].entries())
            host.sound.note(f, 0.32, 0.13, 0, j * 0.2);
        }
      }
      const mariachi = [-258, 195];
      function gathering(p, n, fans) {
        if (!visible(p)) return;
        for (let i = 0; i < n; i++) {
          const a = i * 2.4,
            radius = fans ? 100 + (i % 11) * 2 + (m - 1260) / 1.5 : 6 + (i % 8) + Math.max(0, 15 - t) * 0.7;
          actor([p[0] + radius * Math.cos(a), p[1] + radius * Math.sin(a) * 0.64], i);
        }
      }
      if (!state.rain && m >= 1080 && m < 1260) {
        gathering(mariachi, 36, false);
        for (let j = 0; j < 4; j++) actor([mariachi[0] + j * 1.8, mariachi[1]], 5, true);
        markers.push(() => {
          for (let j = 0; j < 4; j++)
            spot(c, mariachi[0] + j * 1.8, mariachi[1] - 3.1, 1.15, 0.47, "#563821");
        });
        if (visible(mariachi) && t >= state.nextSong) {
          state.nextSong = t + 10;
          for (const [i, hz] of [523, 659, 784, 880, 784, 659, 587, 523].entries())
            host.sound.note(hz, 0.31, 0.11, 0, i * 0.18);
        }
      }
      if (m >= 1260 && m < 1350 && !state.rain)
        gathering(plane(host.scene.metroPlaces.jalisco.point), 110, true);
      if (m < 60 && visible(crypt))
        for (let i = 0; i < 8; i++)
          markers.push(() => {
            const x = crypt[0] + Math.cos(t * 0.45 + i * 3) * 15,
              y = crypt[1] + Math.sin(t + i) * 4 - 7;
            spot(c, x, y, 1.6, 2.6, "#e6ffffbe");
            spot(c, x - 0.5, y - 0.3, 0.28, 0.4, "#444256");
            spot(c, x + 0.5, y - 0.3, 0.28, 0.4, "#444256");
          });
    }
  }
  batch.flush(c, w, h);
  c.save();
  c.translate(x0, y0);
  c.scale(z, z);
  for (const draw of markers) draw();
  if (saved.dog) dog(c, here[0] - 4 + Math.sin(t) * 2, here[1] + 3, t);
  if (state.vendor) {
    const [x, y] = state.vendor;
    spot(c, x, y, 2.6, 1, "#845231");
    spot(c, x, y - 2, 1.9, 2.5, "#bb6529");
    spot(c, x, y - 4, 3.8, 1, "#fdb744");
    hits.push({ kind: "vendor", p: state.vendor });
  }
  if (state.hunt) {
    tortas.forEach((p, i) => {
      if (saved.found.includes(i)) return;
      sandwich(c, ...p, Math.max(3, 10 / z));
      hits.push({ kind: "torta", p, i });
    });
  }
  for (const flock of state.flocks) {
    const age = t - flock.t;
    for (let j = 0; j < 14; j++) {
      const x = flock.p[0] + age * 10 * Math.sin(j * 3.6),
        y = flock.p[1] - age * (4 + j);
      const flap = Math.sin(t * 15 + j) * 1.3;
      line(
        c,
        [
          [x - 1.5, y - flap],
          [x, y],
          [x + 1.5, y - flap],
        ],
        "#fffceb",
        0.5,
      );
    }
  }
  if (following) {
    const { p } = activity(following, state);
    spot(c, p[0], p[1] - 7, 1.5, 1.5, "#fff5ca");
    spot(c, p[0], p[1] - 7, 0.95, 0.95, "#b93926");
  }
  c.restore();
  if (state.rain || state.bread > t || id === "luna" || id === "jacarandas") {
    const r = rand(122);
    const bread = state.bread > t;
    for (let i = 0; i < (bread ? 68 : state.rain ? 220 : 82); i++) {
      const speed = state.rain ? 440 : bread ? 140 : 22;
      const y = ((r() * h + t * speed * (0.5 + r())) % (h + 30)) - 15,
        x = (r() * w + Math.cos(t + i) * 8 - y * 0.23 + w) % w;
      if (bread) sandwich(c, x, y, 10);
      else if (state.rain)
        line(
          c,
          [
            [x, y],
            [x - 2, y + 10],
          ],
          "#bdedff90",
          1.2,
        );
      else spot(c, x, y, 1.8, 1.17, id === "luna" ? "#fffbbc" : "#c89cee");
    }
  }
  return hits;
}
