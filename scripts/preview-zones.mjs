import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { root, zonesDir } from "./paths.mjs";
import { readZones } from "./zones.mjs";
const ui = join(root, "tools/zone-preview");
const fixed = new Map([
  ["/", [join(ui, "index.html"), "text/html; charset=utf-8"]],
  ["/preview.js", [join(ui, "preview.js"), "text/javascript"]],
  ["/projection.js", [join(root, "src/core/projection.js"), "text/javascript"]],
]);
const types = { webp: "image/webp", png: "image/png", jpg: "image/jpeg" };
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, "http://localhost").pathname;
    if (req.method !== "GET") {
      res.writeHead(405, { Allow: "GET" }).end();
      return;
    }
    if (path === "/zones.json") {
      const zs = await readZones(zonesDir);
      res
        .writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" })
        .end(JSON.stringify(zs));
      return;
    }
    let route = fixed.get(path);
    if (!route && path.startsWith("/zones/")) {
      const zs = await readZones(zonesDir);
      for (const z of zs)
        for (const a of [z.ground, ...z.places.map((p) => p.art)].filter(Boolean)) {
          if (path === "/zones/" + z.id + "/" + a.file)
            route = [join(zonesDir, z.id, a.file), types[a.file.split(".").at(-1)]];
        }
    }
    if (!route) {
      res.writeHead(404).end();
      return;
    }
    const data = await readFile(route[0]);
    res.writeHead(200, { "Content-Type": route[1], "Cache-Control": "no-store" }).end(data);
  } catch (error) {
    res.writeHead(422, { "Content-Type": "text/plain; charset=utf-8" }).end(error.message);
  }
});
const host = process.env.HOST || "127.0.0.1";
server.listen(Number(process.env.PORT || 5173), host, () =>
  console.log("Taller de zonas en http://" + host + ":" + server.address().port),
);
