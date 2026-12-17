import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 880 } });
    page.setDefaultTimeout(5000);
    await page.goto(process.env.TEST_URL ?? "http://localhost:5173");
    const account = page.locator(".account img");
    const edit = async () => {
      await page.getByLabel("Account menu").click();
      await page.getByRole("button", { name: "My profile" }).click();
      await page.waitForURL("**/#/profile");
      await page.getByLabel("Edit profile").click();
    };
    await edit();
    const original = await account.getAttribute("src");
    const choice = page.getByRole("button", { name: "Avatar 4" });
    const selected = await choice.locator("img").getAttribute("src");
    await choice.click();
    const saved = page
      .locator("dialog [role=status]")
      .filter({ hasText: "Saved" });
    await saved.waitFor();
    assert.equal(await account.getAttribute("src"), selected);
    assert.equal(
      await page
        .locator("dialog[open]")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
      true,
    );
    await page.reload();
    await edit();
    assert.equal(await choice.getAttribute("aria-pressed"), "true");
    const file = page.getByLabel("Picture file");
    await file.setInputFiles({
      name: "invalid.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("broken"),
    });
    await page.getByText(/Could not read this image/).waitFor();
    assert.equal(await account.getAttribute("src"), selected);
    const buffer = await choice.screenshot();
    await file.setInputFiles({
      name: "sample.png",
      mimeType: "image/png",
      buffer,
    });
    await saved.waitFor();
    const photo = await account.getAttribute("src");
    assert.match(photo, /^data:image\/jpeg;base64,/);
    await page.reload();
    await edit();
    assert.equal(await account.getAttribute("src"), photo);
    assert.equal(
      await page.locator(".identity img").getAttribute("src"),
      photo,
    );
    await page.getByText("Done").click();
    await page.getByRole("link", { name: "Family tree" }).click();
    assert.equal(
      await page.locator(".card.picked img").getAttribute("src"),
      photo,
    );
    await edit();
    await page.getByRole("button", { name: "Reset", exact: true }).click();
    await saved.waitFor();
    assert.equal(await account.getAttribute("src"), original);
    await page.close();
    console.log(width, "passed");
  }
} finally {
  await browser.close();
}
