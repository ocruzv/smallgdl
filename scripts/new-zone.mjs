import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { zonesDir } from "./paths.mjs";
const [id, name] = process.argv.slice(2);
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id || "") || !name?.trim())
  throw Error('Uso: npm run zone:new -- mi-zona "Nombre de la zona"');
const dir = join(zonesDir, id);
await mkdir(dir);
await writeFile(join(dir, "zone.json"), JSON.stringify({ id, name, places: [] }, null, 2) + "\n", {
  flag: "wx",
});
console.log("Agrega tus lugares en zonas con el formato de CONTRIBUTING.md: " + join(dir, "zone.json"));
