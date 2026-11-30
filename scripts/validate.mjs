import { zonesDir } from "./paths.mjs";
import { readZones } from "./zones.mjs";
const zones = await readZones(zonesDir);
console.log(zones.length + " colecciones, " + zones.reduce((n, z) => n + z.places.length, 0) + " lugares.");
