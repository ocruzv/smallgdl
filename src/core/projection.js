import coverage from "../../data/coverage.json" with { type: "json" };
export const cityRadius = coverage.radiusMetres;
// Local east/north metres and the oblique drawing plane share the same origin.
export const origin = [-103.3429, 20.6768];
const longitudeMetres = 111320 * Math.cos((origin[1] * Math.PI) / 180);
export function localPoint([longitude, latitude]) {
  return [(longitude - origin[0]) * longitudeMetres, (latitude - origin[1]) * 110700];
}
const bearing = (-43 * Math.PI) / 180;
export const cosine = Math.cos(bearing),
  sine = Math.sin(bearing),
  tilt = 0.65,
  rise = 0.79;
export const plane = ([x, y], height = 0) => [
  x * cosine + y * sine,
  (x * sine - y * cosine) * tilt - height * rise,
];
export const inversePlane = (u, v) => [cosine * u + (sine * v) / tilt, sine * u - (cosine * v) / tilt];

// Test both pairs of tile and viewport axes before fetching the ground image.
export function visibleGround(i, j, view, cam, w, h) {
  const x = i * 512,
    y = j * 512;
  if (x > view[2] || x + 512 < view[0] || y > view[3] || y + 512 < view[1]) return false;
  const [u, v] = plane([x + 256, y + 256]);
  const span = 256 * (Math.abs(cosine) + Math.abs(sine));
  return (
    Math.abs(u - cam.x) <= span + w / (2 * cam.z) + 1 &&
    Math.abs(v - cam.y) <= span * tilt + h / (2 * cam.z) + 1
  );
}

export function inRing(x, y, ring) {
  let yes = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i],
      b = ring[j];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) yes = !yes;
  }
  return yes;
}
