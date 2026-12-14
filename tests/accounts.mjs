import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 850 } });
  p.setDefaultTimeout(6000);
  await p.goto(process.env.TEST_URL ?? "http://localhost:5173/");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const change = async (email) => {
    await Promise.all([
      p.waitForEvent("load"),
      p
        .getByRole("combobox", { name: "Demo account", exact: true })
        .selectOption(email),
    ]);
    await click("Family links");
  };
  await click("Family links");
  await p.getByLabel("Family member").selectOption("8");
  await p.getByLabel("Relative’s email").selectOption("ethan@example.com");
  await click("Create invitation");
  await p.getByText(/Pending · Ethan/).waitFor();
  await change("laura@example.com");
  assert.equal(await p.locator(".linkbox").count(), 0);
  await change("ethan@example.com");
  await p.getByLabel("Who is this").selectOption("8");
  await click("Accept invitation");
  await p.getByText(/Connected · Emma/).waitFor();
  await change("emma@example.com");
  await p.getByText(/Connected · Ethan/).waitFor();
  await click("Disconnect");
  await change("ethan@example.com");
  assert.equal(await p.locator(".linkbox").count(), 0);
  console.log("Demo invitation, acceptance and revocation passed");
} finally {
  await browser.close();
}
