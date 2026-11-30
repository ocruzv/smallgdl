import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
import { localPoint } from "../src/core/projection.js";
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

function check(ok, where, message) {
  if (!ok) throw new Error(where + " — " + message);
}
function position(point, where) {
  check(
    Array.isArray(point) &&
      point.length === 2 &&
      point.every(Number.isFinite) &&
      Math.abs(point[0]) <= 180 &&
      Math.abs(point[1]) <= 90,
    where,
    "se espera [longitud, latitud] en WGS84",
  );
}
async function checkImage(asset, directory, where) {
  check(
    typeof asset.file === "string" && /^[\w-]+\.(?:webp|png|jpg)$/.test(asset.file),
    where,
    "nombre de imagen inválido",
  );
  check(typeof asset.credit === "string" && asset.credit.trim(), where, "falta el crédito de la imagen");
  const data = await readFile(join(directory, asset.file));
  const kind = asset.file.split(".").at(-1);
  const valid =
    kind === "webp"
      ? data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP"
      : kind === "png"
        ? data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
        : data[0] === 255 && data[1] === 216;
  check(valid, where, "el archivo no corresponde al formato de imagen");
}
export async function readZones(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const zones = [];
  const ids = new Set();
  for (const dir of entries.filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name, "en"))) {
    const path = join(directory, dir.name, "zone.json");
    const zone = JSON.parse(await readFile(path, "utf8"));
    check(
      slug.test(zone.id) && dir.name === zone.id && typeof zone.name === "string" && zone.name.trim(),
      path,
      "id o nombre de zona inválido",
    );
    check(zone.order === undefined || Number.isFinite(zone.order), path, "orden inválido");
    check(Array.isArray(zone.places), path, "places debe ser una lista");
    if (zone.ground !== undefined) {
      const g = zone.ground;
      check(
        g && Array.isArray(g.bbox) && g.bbox.length === 4,
        path,
        "bbox debe indicar oeste, sur, este y norte",
      );
      position(g.bbox.slice(0, 2), path);
      position(g.bbox.slice(2), path);
      check(g.bbox[0] < g.bbox[2] && g.bbox[1] < g.bbox[3], path, "extensión de suelo invertida");
      await checkImage(g, join(directory, dir.name), path);
    }
    for (const p of zone.places) {
      const where = zone.id + "/" + p.id;
      check(
        typeof p.id === "string" &&
          (slug.test(p.id) || (p.builtin && p.id === "cityHall")) &&
          !Object.hasOwn(Object.prototype, p.id),
        where,
        "id inválido",
      );
      check(!ids.has(p.id), where, "id duplicado");
      ids.add(p.id);
      if (p.builtin) {
        check(typeof p.label === "string" && !p.base, where, "referencia interna inválida");
        continue;
      }
      check(p.base === undefined || p.base === p.id, where, "el id de base debe coincidir con el lugar");
      check(typeof p.name === "string" && p.name.trim(), where, "falta el nombre");
      for (const key of ["short", "label", "kind", "zone", "note", "alias"])
        check(p[key] === undefined || typeof p[key] === "string", where, key + " debe ser texto");
      check(p.top === undefined || (Number.isFinite(p.top) && p.top >= 0), where, "altura ilustrada inválida");
      position(p.coordinates, where);
      check(p.ring === undefined || p.sectors === undefined, where, "usa ring o sectors para la huella");
      if (p.sectors !== undefined)
        check(
          Array.isArray(p.sectors) && p.sectors.length >= 2,
          where,
          "sectors necesita dos o más perímetros",
        );
      for (const ring of p.sectors ?? (p.ring === undefined ? [] : [p.ring])) {
        check(Array.isArray(ring) && ring.length >= 4, where, "el perímetro necesita tres vértices y cierre");
        ring.forEach((point) => position(point, where));
        check(
          same(ring[0], ring.at(-1)) && new Set(ring.map(String)).size >= 3,
          where,
          "perímetro abierto o degenerado",
        );
        const r = ring.map(localPoint);
        check(
          Math.abs(r.slice(1).reduce((area, b, i) => area + r[i][0] * b[1] - b[0] * r[i][1], 0)) > 0.02,
          where,
          "perímetro sin superficie",
        );
      }
      for (const flag of ["bakedTrees", "excludeThroughTraffic"])
        check(p[flag] === undefined || typeof p[flag] === "boolean", where, flag + " debe ser booleano");
      for (const group of ["keepBuildingsAt", "busShelters"])
        if (p[group] !== undefined) {
          check(Array.isArray(p[group]), where, group + " necesita una lista de puntos");
          p[group].forEach((point) => position(point, where));
        }
      if (p.replacesCivic !== undefined)
        check(
          typeof p.replacesCivic === "string" && slug.test(p.replacesCivic),
          where,
          "referencia cívica inválida",
        );
      if (p.overviewHeight !== undefined)
        check(
          p.art && Number.isFinite(p.overviewHeight) && p.overviewHeight > 0,
          where,
          "altura en la vista general inválida",
        );
      if (p.art) {
        await checkImage(p.art, join(directory, dir.name), where);
        if (p.art.thumbnail !== undefined)
          await checkImage({ file: p.art.thumbnail, credit: p.art.credit }, join(directory, dir.name), where);
        const rect = p.art.plate;
        check(
          Array.isArray(rect) && rect.length === 4 && rect.every(Number.isFinite) && rect[2] > 0 && rect[3] > 0,
          where,
          "plate debe indicar [izquierda, arriba, ancho, alto] en metros isométricos",
        );
      }
    }
    for (const p of zone.places)
      if (p.links !== undefined) {
        check(
          Array.isArray(p.links) &&
            p.links.every(
              (link) =>
                zone.places.some((other) => other.id === link.to) &&
                typeof link.text === "string" &&
                link.text.trim(),
            ),
          zone.id + "/" + p.id,
          "enlace a un lugar desconocido de la colección",
        );
      }
    zones.push(zone);
  }
  return zones.sort((a, b) => (a.order ?? 1000) - (b.order ?? 1000) || a.id.localeCompare(b.id, "en"));
}

export function applyZones(zones, scene, metro, artwork) {
  const base = scene.metroPlaces;
  const registry = Object.create(null);
  const centre = scene.landmarks.cathedral || [0, 0];
  let radius = 23000;
  const extend = (point) => {
    radius = Math.max(radius, Math.hypot(point[0] - centre[0], point[1] - centre[1]) + 600);
  };
  for (const z of zones)
    if (z.ground) {
      const key = "zone-ground-" + z.id;
      const sw = localPoint(z.ground.bbox.slice(0, 2)),
        ne = localPoint(z.ground.bbox.slice(2));
      metro.art[key] = artwork.get(key);
      scene.topography.tiles.push({ bounds: [...sw, ...ne], art: key, level: "zone" });
      for (const x of [sw[0], ne[0]]) for (const y of [sw[1], ne[1]]) extend([x, y]);
    }
  for (const z of zones)
    for (const p of z.places) {
      if (p.builtin) {
        check(
          Object.hasOwn(scene.landmarks, p.id) || Object.hasOwn(scene.neighborhoods, p.id),
          p.id,
          "referencia interna ausente",
        );
        continue;
      }
      check(
        !Object.hasOwn(scene.landmarks, p.id) &&
          !Object.hasOwn(scene.neighborhoods, p.id) &&
          !Object.hasOwn(scene.venueRedirects || {}, p.id),
        p.id,
        "el id ya pertenece a un lugar o una redirección",
      );
      const original = p.base && base[p.base];
      if (p.base) check(original, p.id, "falta el registro en el paquete cartográfico");
      const point = localPoint(p.coordinates).map((n) => Math.round(n * 100) / 100);
      const place = { top: 0, icon: "pin", zone: z.name, note: "", ...original, point, name: p.name };
      for (const key of ["short", "kind", "zone", "note", "alias"])
        if (p[key] !== undefined) place[key] = p[key];
      if (p.ring || p.sectors) {
        const sectors = (p.sectors || [p.ring]).map((ring) => ring.map(localPoint));
        place.ring = sectors[0];
        if (p.sectors) place.sectors = sectors;
        place.bounds = [Infinity, Infinity, -Infinity, -Infinity];
        for (const ring of sectors)
          for (const vertex of ring) {
            const [x, y] = vertex,
              b = place.bounds;
            b[0] = Math.min(b[0], x);
            b[1] = Math.min(b[1], y);
            b[2] = Math.max(b[2], x);
            b[3] = Math.max(b[3], y);
            extend(vertex);
          }
        place.mappedVenue = true;
        place.fitGrounds = true;
      }
      if (p.replacesCivic) {
        const old = p.replacesCivic;
        check(
          scene.civic?.sites.some((site) => site.id === old),
          p.id,
          "falta el recinto cívico que se reemplaza",
        );
        check(
          !Object.hasOwn(scene.venueRedirects, old) &&
            !Object.hasOwn(base, old) &&
            !Object.hasOwn(registry, old) &&
            old !== p.id,
          p.id,
          "el identificador cívico ya está en uso",
        );
        scene.venueRedirects[old] = p.id;
        scene.civic.sites = scene.civic.sites.filter((site) => site.id !== old);
      }
      for (const flag of ["bakedTrees", "excludeThroughTraffic"])
        if (p[flag] !== undefined) place[flag] = p[flag];
      for (const coord of p.busShelters || []) {
        const anchor = localPoint(coord);
        const cell = Math.floor(anchor[0] / 512) + "_" + Math.floor(anchor[1] / 512);
        scene.busShelterCells ??= {};
        (scene.busShelterCells[cell] ??= []).push(anchor);
      }
      if (p.keepBuildingsAt) place.keepBuildingsAt = p.keepBuildingsAt.map(localPoint);
      if (p.overviewHeight !== undefined) place.overviewHeight = p.overviewHeight;
      if (p.links) place.links = p.links;
      if (p.top !== undefined) place.top = p.top;
      if (!original) {
        place.contributed = true;
        extend(point);
      }
      if (p.art) {
        metro.art[p.id] = artwork.get(p.id);
        metro.plates[p.id] = p.art.plate;
        const thumbKey = "udg-mini-" + p.id;
        if (p.art.thumbnail) metro.art[thumbKey] = artwork.get(thumbKey);
        else delete metro.art[thumbKey];
        if (
          !original &&
          Math.hypot(point[0] - centre[0], point[1] - centre[1]) + Math.max(...p.art.plate.slice(2)) > 10000
        )
          place.outerPlate = true;
      }
      registry[p.id] = place;
    }
  scene.metroPlaces = registry;
  scene.panRadius = radius;
}
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
export function placeOptions(zones) {
  return zones
    .map(
      (z) =>
        '<optgroup label="' +
        esc(z.name) +
        '">' +
        z.places
          .map((p) => '<option value="' + esc(p.id) + '">' + esc(p.label || p.short || p.name) + "</option>")
          .join("") +
        "</optgroup>",
    )
    .join("\n");
}

export function zoneCredits(zones) {
  const credits = new Set(
    zones.flatMap((z) => [z.ground?.credit, ...z.places.map((p) => p.art?.credit)]).filter(Boolean),
  );
  return [...credits].map((credit) => "<p>" + esc(credit) + "</p>").join("");
}
