import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile, rename, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { root, assetsDir } from "./paths.mjs";
export const digest = (data) => createHash("sha256").update(data).digest("hex");
export const lock = JSON.parse(await readFile(join(root, "data/assets.lock.json"), "utf8"));

// Publish a complete file with a rename. A second import can safely reuse the same cache.
export async function atomicFile(file, data) {
  const tmp = file + "." + crypto.randomUUID() + ".tmp";
  try {
    await writeFile(tmp, data);
    await rename(tmp, file);
  } finally {
    await rm(tmp, { force: true });
  }
}
export async function visitPack(source, visit) {
  for (const [name, hash] of Object.entries(lock.files)) {
    const data = await readFile(join(source, name)).catch(() => {
      throw Error(
        "Falta " + name + " en " + source + ". Importa el paquete con npm run assets:import -- /ruta/atlas",
      );
    });
    if (digest(data) !== hash) throw Error("SHA-256 incorrecto: " + name);
    await visit(name, data);
  }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  if (!process.argv[2]) throw Error("Uso: npm run assets:import -- /ruta/a/atlas");
  await mkdir(assetsDir, { recursive: true });
  await visitPack(resolve(process.argv[2]), (name, data) => atomicFile(join(assetsDir, name), data));
  console.log(Object.keys(lock.files).length + " archivos verificados en " + assetsDir);
}
