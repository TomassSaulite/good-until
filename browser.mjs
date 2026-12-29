import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import "./scripts/demo.mjs";

const browser = await chromium.launch(
  process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: process.env.CI ? "chrome" : "msedge" },
);
try {
  const page = await browser.newPage({
    viewport: { width: 1120, height: 900 },
    deviceScaleFactor: 1.5,
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) =>
    route.request().url() === "http://localhost/good-until/"
      ? route.fulfill({ path: "site/index.html" })
      : route.abort(),
  );
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 2000));
  await page.goto("http://localhost/good-until/");

  async function check(poll, tracked, value) {
    assert.deepEqual(await page.locator("article b").allTextContents(), [
      String(poll),
      String(tracked),
    ]);
    assert.deepEqual(await page.locator("article strong").allTextContents(), [
      value,
      value,
    ]);
    assert.equal(await page.locator("#poll .written").count(), poll);
    assert.equal(await page.locator("#watch .written").count(), tracked);
  }
  await check(1, 1, "0s ago");
  await page.clock.runFor(6000);
  await check(7, 2, "5s ago");
  await page.clock.runFor(14000);
  await check(21, 5, "20s ago");
  assert.equal(
    await page.locator("#savings").textContent(),
    "16 fewer writes with good-until",
  );
  assert.ok(await page.locator("#stop").isDisabled());
  if (process.argv.includes("--screenshot")) {
    const { y, height } = await page.locator("#comparison").boundingBox();
    await page.screenshot({
      path: "docs/comparison.png",
      clip: { x: 0, y, width: 1120, height },
    });
  }

  await page.locator("#restart").click();
  await check(1, 1, "0s ago");
  await page.clock.runFor(1000);
  await page.locator("#stop").click();
  await page.clock.runFor(6000);
  await check(2, 1, "0s ago");

  await page.setViewportSize({ width: 360, height: 800 });
  for (const step of [2, 10, 20]) {
    await page.locator(`[data-step="${step}"]`).click();
    await check(1, 1, "0s ago");
    await page.clock.runFor(step * 1000);
    await check(step + 1, 2, step + "s ago");
    assert.ok(
      (await page.locator("pre code").textContent()).includes(
        `Math.floor(age / ${step})`,
      ),
    );
  }
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await page.locator("#copy").click();
  await page.getByText("Copied!", { exact: true }).waitFor();
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    await page.locator("pre code").textContent(),
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
