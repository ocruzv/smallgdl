import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { cosine, sine, tilt } from "../src/core/projection.js";
const base = process.argv[2] || "http://127.0.0.1:5173/";
const browser = await chromium.launch(
  process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: "chrome" },
);
try {
  // Exercise the real arrival, which used to fetch the whole metropolitan panorama and both height grids.
  {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "no-preference",
    });
    const files = new Set();
    const errors = [];
    page.on("request", (r) => files.add(r.url()));
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelector("#scale-bar")?.style.width);
    await page.waitForLoadState("networkidle");
    const { region, elevations, streetIndex, landmark, landings, fullTiles } = await page.evaluate(async () => {
      const config = JSON.parse(document.querySelector("#atlas-config").textContent);
      const unpack = async (path) =>
        new Response((await fetch(path)).body.pipeThrough(new DecompressionStream("gzip"))).json();
      const [scene, art] = await Promise.all([unpack(config.scene), unpack(config.art)]);
      const absolute = (path) => new URL(path, location.href).href;
      return {
        streetIndex: absolute(scene.streetIndex),
        landings: art.landings.map((p) => absolute(p.src)),
        fullTiles: art.tiles.flatMap((t) => [t.compact, t.image].filter(Boolean).map(absolute)),
        region: absolute(art.metro.overview),
        elevations: scene.topography.grids.flatMap((g) =>
          [g.samples, g.coarse?.samples, ...Object.values(g.patches || {}).map((p) => p.samples)]
            .filter(Boolean)
            .map(absolute),
        ),
        landmark: "cerro-del-cuatro",
      };
    });
    assert.ok(
      !files.has(region) && !elevations.some((f) => files.has(f)),
      "La llegada a la Catedral descargó recursos del panorama o del relieve lejano",
    );
    assert.equal(
      landings.filter((url) => files.has(url)).length,
      1,
      "La Catedral debe usar un solo encuadre de llegada",
    );
    assert.ok(
      !fullTiles.some((url) => files.has(url)),
      "El vuelo solicitó una lámina completa ajena al encuadre",
    );
    assert.ok(!files.has(streetIndex), "El callejero se descargó antes de abrir Buscar");
    await page.locator("[data-panel=buscar]").click();
    await page.locator("#find-place").fill("Calle Garibaldi");
    await page
      .getByRole("button", { name: /^Calle Garibaldi/ })
      .first()
      .waitFor();
    assert.ok(files.has(streetIndex), "Faltó descargar el callejero");
    await page.keyboard.press("Escape");
    await page.evaluate((id) => {
      location.hash = "lugar=" + id;
    }, landmark);
    await page.waitForFunction(() => document.querySelector("#place-picker")?.value === "cerro-del-cuatro");
    await page.waitForFunction(
      (elevations) => performance.getEntriesByType("resource").some((r) => elevations.includes(r.name)),
      elevations,
    );
    assert.deepEqual(errors, []);
    await page.close();
    console.log("Carga localizada verificada en la Catedral y el Cerro del Cuatro");
  }
  // A mismatched photography source used to add a yellow cast right along the historic rectangle.
  for (const [u, v, z] of [
    [0, 75, 0.134],
    [-1110, 18, 1.55],
  ]) {
    const page = await browser.newPage({ viewport: { width: 960, height: 840 }, reducedMotion: "reduce" });
    await page.goto(base + "#vista=" + [u, v, z].join(","));
    await page.waitForFunction(() => document.querySelector("#scale-bar")?.style.width);
    await page.waitForLoadState("networkidle");
    const cast = await page.evaluate(
      async ({ u, v, z, cosine, sine, tilt }) => {
        const urls = JSON.parse(document.querySelector("#atlas-config").textContent);
        const response = await fetch(urls.scene);
        const {
          bounds: [[west, south], [east, north]],
        } = await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).json();
        const canvas = document.querySelector("#city"),
          { width, height } = canvas;
        const { data } = canvas.getContext("2d").getImageData(0, 0, width, height);
        const sums = [0, 0],
          counts = [0, 0];
        for (let y = 0; y < height; y += 2)
          for (let x = 0; x < width; x += 2) {
            const a = u + (x + 0.5 - width / 2) / z,
              b = (v + (y + 0.5 - height / 2) / z) / tilt;
            const e = cosine * a + sine * b,
              n = sine * a - cosine * b;
            const d = Math.min(e - west, east - e, n - south, north - n);
            if (Math.abs(d) < 12 || Math.abs(d) > 78) continue;
            const side = d < 0 ? 0 : 1,
              k = (width * y + x) * 4;
            sums[side] += data[k] - data[k + 2];
            counts[side]++;
          }
        return sums[1] / counts[1] - sums[0] / counts[0];
      },
      { u, v, z, cosine, sine, tilt },
    );
    assert.ok(Math.abs(cast) < 9, `Salto cromático en el perímetro del Centro a zoom ${z}: ${cast}`);
    await page.close();
  }
  console.log("Color continuo en la vista del valle y junto al Parque del Refugio");
  for (const viewport of [
    { width: 1024, height: 760 },
    { width: 390, height: 844 },
  ]) {
    const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
    const problems = [];
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("response", (r) => {
      if (r.status() >= 400 && new URL(r.url()).pathname.includes("/atlas/"))
        problems.push(r.status() + " " + r.url());
    });
    await page.goto(base + "#lugar=musa", { waitUntil: "domcontentloaded" });
    for (const id of [
      "musa",
      "acuario-zoologico",
      "ciudad-del-sol",
      "cerro-del-cuatro",
      "cathedral",
      ...process.argv.slice(3),
    ]) {
      await page.evaluate((id) => {
        location.hash = "lugar=" + id;
      }, id);
      await page.waitForFunction(
        (id) =>
          document.querySelector("#place-picker")?.value === id && !document.querySelector("#map-tip").hidden,
        id,
      );
      assert.equal(await page.locator('#labels button[data-place="' + id + '"]').count(), 1);
    }
    await page.locator("[data-panel=buscar]").click();
    await page.locator("#find-place").fill("piramide del sol");
    await page.locator("#find-results button").first().click();
    assert.equal(await page.locator("#place-picker").inputValue(), "glorieta-piramide-del-sol");
    const minimap = page.locator("#minimap");
    assert.ok(await minimap.isVisible(), "El minimapa debe estar visible también en móvil");
    await page.waitForFunction(
      () => {
        // An empty cached background still shows the camera rectangle. Sample the map itself.
        const canvas = document.querySelector("#minimap canvas");
        const pixels = canvas.getContext("2d").getImageData(65, 50, 145, 80).data;
        return new Set(new Uint32Array(pixels.buffer)).size > 1500;
      },
      null,
      { polling: 250 },
    );
    await minimap.click({ position: { x: 25, y: 25 } });
    assert.ok(await page.locator("#map-tip").isHidden());
    const contribute = page.getByRole("link", { name: "Mejora el mapa en GitHub" });
    assert.ok(await contribute.isVisible());
    assert.equal(
      await contribute.getAttribute("href"),
      "https://github.com/ocruzv/smallgdl/blob/main/CONTRIBUTING.md",
    );
    await page.evaluate(() => (location.hash = "vista=-275,-950,0.2574"));
    await page.mouse.move(viewport.width * 0.52, viewport.height * 0.45);
    await page.mouse.wheel(0, 850);
    await page.waitForTimeout(450);
    assert.deepEqual(problems, []);
    await page.close();
    console.log("Navegación y zoom verificados a " + viewport.width + " × " + viewport.height);
  }
} finally {
  await browser.close();
}
