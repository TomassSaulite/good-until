import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: process.env.CI ? "chrome" : "msedge",
});
try {
  const page = await browser.newPage();
  await page.route("http://localhost/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    return ["/demo/index.html", "/dist/index.js"].includes(path)
      ? route.fulfill({ path: "." + path })
      : route.abort();
  });
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 2000));
  await page.goto("http://localhost/demo/index.html");
  await page.clock.runFor(6000);
  assert.deepEqual(await page.locator("b").allTextContents(), ["7", "2"]);
  assert.deepEqual(await page.locator("strong").allTextContents(), [
    "5s ago",
    "5s ago",
  ]);
  await page.locator("button").click();
  assert.deepEqual(await page.locator("b").allTextContents(), ["1", "1"]);
} finally {
  await browser.close();
}
