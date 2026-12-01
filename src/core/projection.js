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
