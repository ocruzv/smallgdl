import { checkUniverses } from "./universes-browser.mjs";
import { stories } from "../src/experiences/catalog.js";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { cosine, sine, tilt } from "../src/core/projection.js";
const base = process.argv[2] || "http://127.0.0.1:5173/";
async function checkBellDrag(page) {
  await page.locator("#belfries button").first().waitFor({ state: "visible" });
  const { x, y, width, height } = await page.locator("#map-input").boundingBox();
  const startX = Math.round(x + width * 0.57),
    startY = Math.round(y + height * 0.6);
  const bells = () =>
    page.locator("#belfries button").evaluateAll((buttons) =>
      buttons.map((b) => {
        const { x, y } = b.getBoundingClientRect();
        return [Math.round(x), Math.round(y)];
      }),
    );
  const before = await bells();
  const expected = before.map(([x, y]) => [x + 35, y - 25]);
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 35, startY - 25);
  await page.waitForFunction(() => document.querySelector("#city").style.transform);
  assert.deepEqual(await bells(), expected, "Las campanas se despegan de las torres al arrastrar");
  await page.mouse.up();
  await page.waitForFunction(() => !document.querySelector("#city").style.transform);
  assert.deepEqual(await bells(), expected, "Las campanas saltan al soltar el mapa");
}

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
    const { region, elevations, streetIndex, landmark, landings, fullTiles } = await page.evaluate(
      async () => {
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
      },
    );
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
  // Plaza Universidad, opposite the two towers on the L3 tunnel alignment.
  for (const network of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 1000, height: 820 }, reducedMotion: "reduce" });
    const url = base + "#vista=-334.254,277.539,3.34&hora=720&clima=clear&pausa=1";
    await page.goto(url + (network ? "&red=1" : ""), { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelector("#scale-bar")?.style.width);
    await page.waitForLoadState("networkidle");
    const { roof, block, pink } = await page.evaluate(() => {
      const ctx = document.querySelector("#city").getContext("2d");
      // Mean absolute Laplacian of the green channel on the roof and the infill block.
      function detail(x, y, w, h) {
        const { data } = ctx.getImageData(x, y, w, h);
        let total = 0;
        for (let i = 1; i < h - 1; i++)
          for (let j = 1; j < w - 1; j++) {
            const p = (i * w + j) * 4 + 1;
            total += Math.abs(4 * data[p] - data[p - 4] - data[p + 4] - data[p - 4 * w] - data[p + 4 * w]);
          }
        return total / ((w - 2) * (h - 2));
      }
      const { data } = ctx.getImageData(506, 212, 140, 80);
      let pink = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] - data[i + 1] > 48 && data[i + 2] - data[i + 1] > 18) pink++;
      }
      return { roof: detail(468, 525, 74, 35), block: detail(457, 353, 52, 28), pink };
    });
    assert.ok(
      roof > 10 && block > 15,
      `Falta detalle en la azotea o la manzana de Plaza Universidad (${roof}, ${block})`,
    );
    assert.ok(
      network ? pink > 60 : pink < 10,
      `Trazo de L3 incorrecto en ${network ? "la red" : "la ciudad"} (${pink} píxeles rosas)`,
    );
    await page.close();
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
      if (id === "cathedral") await checkBellDrag(page);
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
  {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
      hasTouch: true,
      isMobile: true,
    });
    const errors = [],
      assets = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => assets.push(r.url()));
    await page.route("https://api.open-meteo.com/**", (r) => r.abort());
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    const click = (s) => page.locator(s).click({ timeout: 5000 });
    const find = async (q) => {
      await click("[data-panel=buscar]");
      await page.fill("#find-place", q);
      await page.keyboard.press("Enter");
    };
    const title = () => page.locator("#map-tip strong").innerText();
    const ready = () => page.waitForFunction(() => document.querySelector("#scale-bar")?.style.width);
    await page.goto(base + "#lugar=cathedral&hora=720");
    await ready();
    await click("#play-stories");
    assert.equal(await page.locator("#listen").getAttribute("aria-pressed"), "false");
    await click("#listen");
    assert.equal(await page.locator("#listen").getAttribute("aria-pressed"), "true");
    await click("#listen");
    await click("#close-play");
    for (const pos of [1, 2, 1]) await page.locator("#belfries button:nth-child(" + pos + ")").tap();
    await page.waitForFunction(() => document.querySelector("#stamp")?.innerText.includes("Postal guardada"));
    assert.match(await page.innerText("#map-tip"), /GDL/);
    await page.getByRole("button", { name: "Compartir", exact: true }).click();
    const hash = new URLSearchParams(new URL(page.url()).hash.slice(1));
    assert.equal(hash.get("guino"), "campanas");
    assert.equal(hash.get("toques"), "3");
    assert.equal(hash.get("hora"), "720");
    await page.reload();
    await ready();
    assert.match(await page.innerText("#map-tip"), /GDL/);
    await click("#play-stories");
    await click("#album summary");
    await page.waitForSelector("#cards img");
    assert.equal(await page.locator("#cards img").count(), 1);
    await click("#close-play");
    await page.waitForLoadState("networkidle");
    assets.length = 0;
    const barrioResponse = page.waitForResponse((r) => r.url().endsWith(".webp") && r.ok(), {
      timeout: 6000,
    });
    await page.evaluate(() => (location.hash = "lugar=santa-tere"));
    await barrioResponse;
    await page.waitForFunction(() => document.getElementById("place-picker").value === "santa-tere");
    await page.waitForLoadState("networkidle");
    assert.ok(!assets.some((url) => url.endsWith(".bin")), "Se cargó geometría oculta por el barrio");
    await click("#play-stories");
    const streets = page.waitForResponse((r) => r.url().endsWith(".bin") && r.ok(), { timeout: 6000 });
    await click("#art-layer");
    await streets;
    assert.equal(await page.locator("#art-layer").getAttribute("aria-pressed"), "false");
    await page.locator("#city-hour").fill("1380");
    assert.equal(await page.locator("#city-time").innerText(), "23:00");
    await page.selectOption("#sky-choice", "rain");
    await click("#city-now");
    assert.equal(await page.locator("#sky-choice").inputValue(), "auto");
    await click("#close-play");
    await find("sin chile");
    assert.match(await page.innerText("#map-tip"), /sí, échale/);
    await find("birria");
    for (const name of ["Darle un taco a Birote", "Seguir a Birote", "Seguir a Birote", "Usar el boleto"]) {
      await page.getByRole("button", { name, exact: true }).click({ timeout: 5000 });
    }
    assert.equal(await title(), "De puente a puente");
    await find("1542");
    assert.ok(await page.locator(".scene.engraving").count());
    await find("San Johnny");
    assert.equal(await title(), "Mercado San Juan de Dios");
    assert.equal(await page.locator(".scene.engraving").count(), 0);
    await click("[data-panel=red]");
    await click("#boarding-view");
    const stop = await title();
    await click("[data-panel=lugares]");
    await click("#share-view");
    assert.ok(new URLSearchParams(new URL(page.url()).hash.slice(1)).get("anden"));
    await page.reload();
    await ready();
    assert.equal(await title(), stop);
    await find("calandria");
    await page.waitForFunction(
      () => document.querySelector("#map-tip strong")?.textContent === "Calandria eléctrica",
    );
    await click("#speed");
    await click("[data-panel=lugares]");
    await click("#share-view");
    const ride = new URLSearchParams(new URL(page.url()).hash.slice(1));
    assert.equal(ride.get("velocidad"), "2");
    assert.ok(ride.get("calandria"));
    await page.reload();
    await ready();
    assert.equal(await title(), "Calandria eléctrica");
    assert.equal(await page.innerText("#speed"), "2×");
    for (const [id, [, name]] of Object.entries(stories)) {
      await page.evaluate((id) => (location.hash = "guino=" + id + "&hora=720&toques=3&opcion=2"), id);
      await page.waitForFunction(
        (name) => document.querySelector("#map-tip strong")?.innerText === name,
        name,
        { timeout: 5000 },
      );
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
      );
    }
    assert.deepEqual(errors, []);
    await page.close();
    console.log("Guiños, postales, enlaces de andén y carga de barrios verificados en móvil");
  }
  await checkUniverses(browser,base);
} finally {
  await browser.close();
}
