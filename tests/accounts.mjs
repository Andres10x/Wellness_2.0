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
    await p.getByRole("heading", { name: "Family links" }).waitFor();
    await p.getByRole("combobox", { name: "Demo account" }).waitFor();
    assert.equal(
      await p
        .getByRole("combobox", { name: "Demo account", exact: true })
        .inputValue(),
      email,
    );
  };
  assert.equal(
    await p.getByRole("button", { name: "Family links" }).count(),
    0,
  );
  await click("Account menu");
  assert.deepEqual(
    await p
      .locator(".dropdown button")
      .allTextContents()
      .then((labels) => labels.map((s) => s.trim())),
    ["My profile", "Family links"],
  );
  await click("Family links");
  await p.waitForURL("**/#/family-links");
  await p.getByRole("heading", { name: "Family links" }).waitFor();
  assert.equal(await p.locator("dialog[open]").count(), 0);
  await p.goBack();
  await p.getByRole("heading", { name: "Family tree" }).waitFor();
  await p.goForward();
  await p.getByRole("heading", { name: "Family links" }).waitFor();
  await p
    .getByRole("combobox", { name: "Family member", exact: true })
    .selectOption("8");
  await p.getByLabel("Relative’s email").selectOption("ethan@example.com");
  const level = p.getByRole("combobox", { name: "Access level" });
  assert.equal(await level.inputValue(), "Private");
  await click("Share entire tree as Viewer");
  assert.equal(await level.inputValue(), "Viewer");
  assert.equal(await p.getByLabel("Profile access").inputValue(), "true");
  assert.equal(await p.getByLabel(/Include medical/).isChecked(), false);
  await level.selectOption("Private");
  await level.selectOption("Viewer");
  await p.getByRole("checkbox", { name: /David Miller/ }).check();
  await click("Create invitation");
  await p
    .locator(".linkbox")
    .filter({ hasText: "Ethan" })
    .getByText("Pending", { exact: true })
    .waitFor();
  await p.getByText(/1 of 8 profiles/).waitFor();
  await change("laura@example.com");
  assert.equal(await p.locator(".linkbox").count(), 0);
  await change("ethan@example.com");
  await p.getByLabel("Who is this").selectOption("8");
  await click("Accept invitation");
  await p
    .locator(".linkbox")
    .filter({ hasText: "Emma" })
    .getByText("Connected", { exact: true })
    .waitFor();
  await click("View shared profiles");
  const shared = p.getByRole("dialog", { name: "Shared profiles" });
  await shared.getByText("David Miller · Father", { exact: true }).click();
  assert.equal(await shared.locator("summary").count(), 1);
  assert.equal(await shared.locator("input").count(), 0);
  assert.doesNotMatch(await shared.innerText(), /Hypertension|Emma Miller/);
  await click("Close");
  await change("emma@example.com");
  await p
    .locator(".linkbox")
    .filter({ hasText: "Ethan" })
    .getByText("Connected", { exact: true })
    .waitFor();
  await click("Manage access");
  const box = p.locator(".linkbox");
  await box.getByLabel("Access level").selectOption("Editor");
  await box
    .getByLabel("Profile access")
    .selectOption({ label: "Entire family tree" });
  await box.getByLabel(/Include medical/).check();
  await click("Save access");
  await box.getByText(/Access you grant · Editor/).waitFor();
  await change("ethan@example.com");
  await click("View shared profiles");
  await shared.getByText("David Miller · Father", { exact: true }).click();
  assert.equal(await shared.locator(":scope > details").count(), 8);
  await shared
    .locator("details[open] summary")
    .filter({ hasText: "Hypertension" })
    .first()
    .waitFor();
  await shared
    .locator("details[open]")
    .getByLabel("Full name")
    .fill("David Example");
  await click("Save profile");
  await shared.getByText("Changes saved.").waitFor();
  await click("Close");
  await change("emma@example.com");
  await click("Manage access");
  await box.getByLabel("Access level").selectOption("Private");
  await click("Save access");
  await box.getByText(/Access you grant · Private/).waitFor();
  await change("ethan@example.com");
  assert.equal(await p.getByText("View shared profiles").count(), 0);
  await change("emma@example.com");
  await click("Disconnect");
  await change("ethan@example.com");
  assert.equal(await p.locator(".linkbox").count(), 0);
  console.log("Demo invitation, acceptance and revocation passed");
} finally {
  await browser.close();
}
