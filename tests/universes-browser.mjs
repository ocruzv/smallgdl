import assert from "node:assert/strict";
import { worlds } from "../src/universes/model.js";
export async function checkUniverses(browser, base) {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile ? { width: 360, height: 780 } : { width: 1280, height: 800 },
      hasTouch: mobile,
      isMobile: mobile,
      reducedMotion: "reduce",
    });
    const errors = [],
      files = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => files.push(r.url()));
    await page.route("https://api.open-meteo.com/**", (r) => r.abort());
    if (mobile)
      await page.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          if (type === "webgl2") return null;
          return original.call(this, type, ...args);
        };
        Object.defineProperty(navigator, "clipboard", { value: undefined });
      });
    const use = (id) => page.locator('[data-do="' + id + '"]:visible').click({ timeout: 5000 });
    const ready = () => page.waitForFunction(() => document.querySelector(".u-city")?.style.transform);
    const frame = () =>
      page.evaluate(
        () =>
          new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))),
      );
    const real = base + "#lugar=cathedral&pausa=1";
    await page.goto(real);
    await page.locator("#belfries button").first().waitFor({ state: "visible" });
    assert.ok(!files.some((url) => /\/(universos|manzanas)-/.test(url)));
    const coords = () => page.locator("#belfries button").first().boundingBox();
    const before = await coords();
    await page.locator("#enter-worlds").click();
    await ready();
    assert.equal(await page.locator("#u-seed").inputValue(), "1542");
    const box = await page.locator(".u-people").boundingBox();
    const canvas = page.locator(".u-city");
    const oldTransform = await canvas.evaluate((el) => el.style.transform);
    await page.mouse.move(box.width / 2, box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.width / 2 + 23, box.height / 2 + 19, { steps: 5 });
    await page.mouse.up();
    await frame();
    assert.notEqual(await canvas.evaluate((el) => el.style.transform), oldTransform);
    await use("plus");
    await use("fit");
    await use("garden");
    await use("dog");
    await page.fill("#u-seed", "332");
    await page.locator("#u-seed").blur();
    assert.equal(await page.locator('[data-do="dog"]').isDisabled(), false);
    await use("clock");
    await use("night");
    await use("rain");
    await use("clock");
    if (mobile) {
      await use("share");
      const link = await page.locator(".u-link").inputValue();
      assert.ok(link.includes("semilla=332") && link.includes("lluvia=1"));
      await page.goto(link);
      await ready();
      await page.reload();
      await ready();
      assert.equal(await page.locator("#u-seed").inputValue(), "332");
      assert.equal(await page.innerText("#u-time"), "20:30");
      await use("exit");
    } else {
      await use("grow");
      await page.waitForFunction(
        () =>
          Number(document.querySelector("#u-progress").value) > 0 &&
          Number(document.querySelector("#u-progress").value) < 100,
      );
      await use("grow");
      for (const [id, [title]] of Object.entries(worlds)) {
        if (id === "luna") continue;
        await use("worlds");
        await use("world:" + id);
        await frame();
        assert.equal(await page.locator("#universes strong").innerText(), title);
      }
      await use("exit");
      await frame();
      assert.equal(page.url(), real);
      assert.deepEqual(await coords(), before);
      for (const n of [1, 2, 2, 1]) await page.locator("#belfries button:nth-child(" + n + ")").click();
      await ready();
      assert.equal(await page.locator("#universes strong").innerText(), worlds.luna[0]);
      await page.keyboard.press("Escape");
      await frame();
    }
    await page.locator("#enter-worlds").click();
    await ready();
    assert.ok(await page.locator('[data-do="dog"]').isDisabled());
    await use("people");
    await use("follow:1");
    await page.locator(".u-follow").waitFor({ state: "visible" });
    await use("stop");
    await use("secrets");
    await use("ghost");
    assert.equal(await page.innerText("#u-time"), "00:00");
    await use("exit");
    await frame();
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log("Universos, semillas, campanas, memoria y navegación con y sin WebGL 2 verificados");
}
