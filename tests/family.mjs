import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
try {
  const p = await browser.newPage();
  p.on("pageerror", console.error);
  p.setDefaultTimeout(12000);
  await p.goto("http://localhost:5173/?studio/#family");
  await p.waitForSelector(".person");
  assert.equal(await p.locator(".person").count(), 6);
  await p.locator("aside input").fill("New child");
  await p.selectOption("select", ["c", "e"]);
  await p.getByText("Save person").click();
  await p.locator("section").getByText("New child").waitFor();
  await p.reload();
  await p.locator("section").getByText("New child").waitFor();
  await p.waitForSelector(".vue-flow__edge path[d]", { state: "attached" });
  assert.equal(await p.locator(".vue-flow__edge").count(), 8);
  const download = p.waitForEvent("download");
  await p.getByText("Export FHIR R4").click();
  assert.equal((await download).suggestedFilename(), "family.fhir.json");
  await p.getByText("Workflow", { exact: true }).click();
  await p.waitForSelector("article.Trigger");
  console.log("Family browser checks passed");
} finally {
  await browser.close();
}
