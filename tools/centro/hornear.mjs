// Offline only. The web client reads the finished images using its existing tile loader.
import { mkdir, readFile, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { metropolitanRecords } from "../../scripts/metropolitan-assets.mjs";
import { root, assetsDir, zonesDir } from "../../scripts/paths.mjs";
import { lock, digest, atomicFile } from "../../scripts/assets.mjs";

import { writeScaledPlate } from "./miniatura.mjs";

const dir = dirname(fileURLToPath(import.meta.url));
const target = join(zonesDir, "centro-historico", "mosaicos");
const pack = JSON.parse(gunzipSync(await readFile(join(assetsDir, lock.art))));
const geometry = JSON.parse(gunzipSync(await readFile(join(dir, "geometria.json.gz"))));
geometry.buildings.push(...JSON.parse(gunzipSync(await readFile(join(dir, "complemento.json.gz")))));
const { fronts } = JSON.parse(await readFile(join(zonesDir, "centro-historico", "vida-barrios.json"), "utf8"));
const dataURI = (b) => "data:image/webp;base64," + b.toString("base64");
const images = { fachadas: dataURI(await readFile(join(dir, "fachadas.webp"))) };
images.barrios = dataURI(await readFile(join(zonesDir, "centro-historico", "fachadas-barrios.webp")));
for (const name of await readdir(join(dir, "materiales"))) {
  images[name.replace(/\.webp$/, "")] = dataURI(await readFile(join(dir, "materiales", name)));
}
// Read the same georeferenced roof and ground pixels as the neighbouring live cells.
const [[west, south], [east, north]] = geometry.bounds;
const photos = new Map();
for await (const { i, j, key, data } of metropolitanRecords(join(root, "data/metropolis"), "ortofotos"))
  if ((i + 1) * 512 > west && i * 512 < east && (j + 1) * 512 > south && j * 512 < north)
    photos.set(key, data.subarray(1));
const ground = [];
for (let i = Math.floor(west / 512); i < Math.ceil(east / 512); i++)
  for (let j = Math.floor(south / 512); j < Math.ceil(north / 512); j++) {
    const key = i + "_" + j,
      original = pack.metro.cells[key]?.[1];
    const bytes =
      photos.get(key) ?? (original && (await readFile(join(assetsDir, original.split("/").at(-1)))));
    if (!bytes) throw Error("Falta ortofoto en el límite del Centro: " + key);
    ground.push({ i, j, src: dataURI(bytes) });
  }
const script = await build({
  entryPoints: [join(dir, "lamina.js")],
  bundle: true,
  format: "iife",
  write: false,
});
await mkdir(target, { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
try {
  const page = await browser.newPage();
  await page.setContent("<canvas></canvas>");
  await page.evaluate(
    (inputs) => {
      globalThis.paintInputs = inputs;
    },
    { geometry, images, fronts, ground },
  );
  await page.addScriptTag({ content: script.outputFiles[0].text });
  const { size, scale, bleed, left, top, width, height } = pack;
  const tiles = [];
  const patches = [];
  for (const { x, y, image } of pack.tiles) {
    const tile = { x, y, size, scale, bleed };
    const updated = await page.evaluate((tile) => globalThis.paintTile(tile, true), tile);
    const bytes = Buffer.from(updated, "base64");
    if (bytes.equals(await readFile(join(assetsDir, image.split("/").at(-1))))) continue;
    const file =
      "cuadro-" + (x - left) / size + "-" + (y - top) / size + "-" + digest(bytes).slice(0, 12) + ".webp";
    await atomicFile(join(target, file), bytes);
    const medium = await writeScaledPlate(page, bytes, target, "media", ((size + 2 * bleed) * scale) / 2, 0.85);
    tiles.push({ x, y, file, medium });
    patches.push({ x, y, image: dataURI(bytes) });
  }
  const overview = dataURI(await readFile(join(assetsDir, pack.overview.split("/").at(-1))));
  const out = await page.evaluate(
    async ({ overview, patches, left, top, width, height, size, bleed, scale }) => {
      async function image(url) {
        const img = new Image();
        img.src = url;
        await img.decode();
        return img;
      }
      const original = await image(overview);
      const canvas = document.createElement("canvas");
      canvas.width = original.width;
      canvas.height = original.height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(original, 0, 0);
      ctx.imageSmoothingQuality = "high";
      for (const patch of patches) {
        ctx.drawImage(
          await image(patch.image),
          bleed * scale,
          bleed * scale,
          size * scale,
          size * scale,
          ((patch.x - left) * canvas.width) / width,
          ((patch.y - top) * canvas.height) / height,
          (size * canvas.width) / width,
          (size * canvas.height) / height,
        );
      }
      return canvas.toDataURL("image/webp", 0.9).split(",")[1];
    },
    { overview, patches, left, top, width, height, size, bleed, scale },
  );
  const overviewBytes = Buffer.from(out, "base64");
  const panorama = "panorama-" + digest(overviewBytes).slice(0, 12) + ".webp";
  await atomicFile(join(target, panorama), overviewBytes);
  const preview = await writeScaledPlate(page, overviewBytes, target, "miniatura", 1080, 0.74);
  await atomicFile(
    join(target, "indice.json"),
    JSON.stringify({ panorama, preview, bridges: geometry.bridges.map((way) => way.id), tiles }, null, 2) +
      "\n",
  );
  console.log(tiles.length + " mosaicos y una vista de conjunto");
} finally {
  await browser.close();
}
