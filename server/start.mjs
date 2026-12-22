import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat, realpath } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { outputDir } from "../scripts/paths.mjs";
import { flightFeed } from "./flights.mjs";

const root = await realpath(outputDir);
await stat(join(root, "index.html"));
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".avif": "image/avif",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
  ".bin": "application/octet-stream",
};
const server = createServer(async (req, res) => {
  try {
    if (!["GET", "HEAD"].includes(req.method)) {
      res.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (pathname === "/api/vuelos") {
      const result = await flightFeed();
      res.writeHead(result.status, Object.fromEntries(result.headers));
      res.end(req.method === "HEAD" ? undefined : await result.text());
      return;
    }
    const index = ["/", "/mapa.html", "/index.html", "/guadalajara-isometrica.html"].includes(pathname);
    const file = await realpath(index ? join(root, "index.html") : resolve(root, "." + pathname));
    if (!file.startsWith(root + sep)) {
      res.writeHead(404).end();
      return;
    }
    const info = await stat(file);
    if (!info.isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": types[extname(file)] || "application/octet-stream",
      "Content-Length": info.size,
      "Cache-Control": index ? "no-cache" : "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    });
    if (req.method === "HEAD") res.end();
    else
      createReadStream(file)
        .on("error", () => res.destroy())
        .pipe(res);
  } catch {
    if (!res.headersSent) res.writeHead(404);
    res.end();
  }
});
const host = process.env.HOST || "127.0.0.1",
  port = Number(process.env.PORT || 5173);
server.listen(port, host, () => console.log("Atlas en http://" + host + ":" + server.address().port));
