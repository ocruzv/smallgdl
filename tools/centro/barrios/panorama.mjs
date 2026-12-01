// npm run build, npm start, then node tools/centro/barrios/panorama.mjs http://127.0.0.1:5173/
import { readFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { assetsDir, zonesDir, root } from "../../../scripts/paths.mjs";
import { atomicFile, digest, lock } from "../../../scripts/assets.mjs";

const base = process.argv[2] || "http://127.0.0.1:5173/";
const pack = JSON.parse(gunzipSync(await readFile(join(assetsDir, lock.art))));
const outer = process.argv.includes("--exterior");
const centreOnly = !outer && process.argv.includes("--centro");
const out = outer
  ? join(root, "data/metropolis/panorama")
  : join(zonesDir, "centro-historico", "panorama-barrios");
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL("./panorama.js", import.meta.url))],
  bundle: true,
  format: "iife",
  write: false,
});
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
try {
  await mkdir(out, { recursive: true });
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1;
    globalThis.bakePictures = new Set();
    const NativeImage = window.Image;
    window.Image = class extends NativeImage {
      constructor(...args) {
        super(...args);
        globalThis.bakePictures.add(this);
      }
    };
  });
  page.on("pageerror", (error) => console.error(error.message));
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort(),
  );
  await page.route("**/atlas/mapa-*.js", (route) =>
    route.fulfill({ contentType: "application/javascript", body: outputFiles[0].text }),
  );
  await page.goto(base + "#vista=0,0,1.6", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => globalThis.readyToPaint?.(), null, { polling: 50 });
  const patches = centreOnly ? JSON.parse(await readFile(join(out, "indice.json"))) : {};
  const tiles = outer
    ? Object.fromEntries(Array.from({ length: 32 * 21 }, (_, n) => [(n % 32) + "_" + Math.floor(n / 32), null]))
    : pack.metro.panoramaTiles;
  for (const [key, src] of Object.entries(tiles)) {
    const [i, j] = key.split("_").map(Number);
    const bytes = await page.evaluate(
      ([i, j, url, centreOnly]) => globalThis.paintRegion(i, j, url, centreOnly),
      [i, j, src && new URL("./atlas/" + src.split("/").at(-1), base).href, centreOnly],
    );
    if (!bytes) continue;
    const tile = Buffer.from(bytes, "base64");
    const file = key + "-" + digest(tile).slice(0, 12) + ".webp";
    await atomicFile(join(out, file), tile);
    patches[key] = file;
  }
  await atomicFile(join(out, "indice.json"), JSON.stringify(patches, null, 2) + "\n");
  console.log(Object.keys(patches).length + " mosaicos metropolitanos");
} finally {
  await browser.close();
}
