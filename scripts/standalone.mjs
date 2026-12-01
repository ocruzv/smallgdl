import { createWriteStream } from "node:fs";
import { readFile, rename, rm } from "node:fs/promises";
import { finished } from "node:stream/promises";
import { once } from "node:events";
import { resolve, join, basename } from "node:path";
import { tmpdir } from "node:os";
import { mkdtemp } from "node:fs/promises";
import { buildAtlas } from "./build.mjs";
import { root } from "./paths.mjs";

const dest = resolve(process.argv[2] || join(root, "guadalajara-isometrica.html"));
const dir = await mkdtemp(join(tmpdir(), "atlas-html-"));
const tmp = dest + "." + crypto.randomUUID() + ".tmp";
try {
  const { shell, entry, config } = await buildAtlas({ output: dir, liveFlights: true });
  const get = (url) => readFile(join(dir, "atlas", basename(url)));
  const assets = new Set([config.scene, config.art]);
  // Only embed resources named in the current scene, artwork or shell.
  const { gunzipSync } = await import("node:zlib");
  for (const url of [config.scene, config.art]) {
    const json = gunzipSync(await get(url)).toString();
    for (const [path] of json.matchAll(/\.\/atlas\/[\w.-]+/g)) assets.add(path);
  }
  const artwork = JSON.parse(gunzipSync(await get(config.art)));
  for (const group of Object.values(artwork.metro.groups || {}))
    for (const [path] of gunzipSync(await get(group))
      .toString()
      .matchAll(/\.\/atlas\/[\w.-]+/g))
      assets.add(path);
  let html = shell.replace("<html ", "<html data-embedded ");
  const marker = '<script id="atlas-config"';
  const index = html.indexOf(marker);
  if (index < 0) throw Error("Falta la configuración del visor");
  let before = html.slice(0, index).replace(/<link rel="preload" as="fetch"[^>]*>\n?/g, "");
  for (const path of new Set([...before.matchAll(/\.\/atlas\/[\w.-]+/g)].map((m) => m[0]))) {
    const mime = path.endsWith(".woff2")
      ? "font/woff2"
      : "image/" + (path.endsWith(".jpg") ? "jpeg" : path.split(".").at(-1));
    before = before.replaceAll(path, "data:" + mime + ";base64," + (await get(path)).toString("base64"));
  }
  const js = (await get(entry)).toString().replace(/<\/script/gi, "<\\/script");
  const after = html
    .slice(index)
    .replace('<script defer src="' + entry + '"></script>', () => "<script>" + js + "</script>");
  const out = createWriteStream(tmp, { flags: "wx" });
  const done = finished(out);
  done.catch(() => {});
  const write = async (text) => {
    if (!out.write(text)) await once(out, "drain");
  };
  try {
    await write(before);
    for (const url of assets)
      await write(
        '<script type="application/octet-stream" id="asset-' +
          basename(url) +
          '">' +
          (await get(url)).toString("base64") +
          "</script>\n",
      );
    out.end(after);
    await done;
  } catch (error) {
    out.destroy();
    await done.catch(() => {});
    throw error;
  }
  await rename(tmp, dest);
  console.log("Mapa en un archivo: " + dest);
} finally {
  await rm(tmp, { force: true });
  await rm(dir, { recursive: true, force: true });
}
