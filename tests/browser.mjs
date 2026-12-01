import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const base = process.argv[2] || "http://127.0.0.1:5173/";
const browser = await chromium.launch(
  process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: "chrome" },
);
try {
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
    await page.waitForFunction(() => {
      // An empty cached background still shows the camera rectangle. Sample the map itself.
      const canvas = document.querySelector("#minimap canvas");
      const pixels = canvas.getContext("2d").getImageData(65, 50, 145, 80).data;
      return new Set(new Uint32Array(pixels.buffer)).size > 1500;
    }, null, { polling: 250 });
    await minimap.click({ position: { x: 25, y: 25 } });
    assert.ok(await page.locator("#map-tip").isHidden());
    const contribute = page.getByRole("link", { name: "Mejora el mapa en GitHub" });
    assert.ok(await contribute.isVisible());
    assert.equal(await contribute.getAttribute("href"), "https://github.com/ocruzv/smallgdl/blob/main/CONTRIBUTING.md");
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
