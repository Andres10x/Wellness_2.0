import assert from "node:assert/strict";
import { once } from "node:events";
import { readdir } from "node:fs/promises";
import express from "express";
import { chromium } from "playwright-core";

// Serve only files from the Pages build. A dev server's SPA fallback hides 404s.
const app = express();
app.use("/Wellness_2.0", express.static("dist"));
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const base = `http://127.0.0.1:${server.address().port}/Wellness_2.0/`;
let browser;
try {
  // The Pages workflow resolves the deployed entry with this filename pattern.
  const entries = (await readdir("dist/assets")).filter((name) =>
    /^index-.*\.js$/.test(name),
  );
  assert.equal(entries.length, 1, "Expected exactly one Pages entry script");
  browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const screens = [
    ["", "Family tree"],
    ["profile/", "My profile"],
    ["family-links/", "Family links"],
    ["records/", "Health records"],
    ["record-connections/", "AI & medical apps"],
    ["prevention/", "Preventive care"],
    ["meal-plans/", "Meal plans"],
    ["fitness/", "Fitness"],
  ];
  async function check(path, title) {
    await page.waitForURL(base + path);
    await page
      .getByRole("heading", { name: title, level: 1, exact: true })
      .waitFor();
    assert.equal(page.url(), base + path);
  }
  for (const [path, title] of screens) {
    assert.equal((await page.goto(base + path)).status(), 200);
    assert.equal(
      await page.locator('script[type="module"][src]').getAttribute("src"),
      "/Wellness_2.0/assets/" + entries[0],
    );
    await check(path, title);
    assert.equal((await page.reload()).status(), 200);
    await check(path, title);
    await page.goto("about:blank");
    await page.goto(base + "#/" + path.replace(/\/$/, ""));
    await check(path, title);
  }
  await page.getByRole("link", { name: "Health records" }).click();
  await check("records/", "Health records");
  await page.goBack();
  await check("fitness/", "Fitness");
  await page.goForward();
  await check("records/", "Health records");
  await page.goto(base + "#/records?private=fixture");
  await check("records/", "Health records");
  await page.goto(base + "#//example.invalid/");
  await check("", "Family tree");
  // Opening a bookmark while already on the tree changes only the fragment.
  await page.goto(base + "#/profile");
  await check("profile/", "My profile");
  assert.deepEqual(errors, []);
  console.log(
    "Static routes, refresh, old bookmarks and browser history passed",
  );
} finally {
  await browser?.close();
  server.close();
}
