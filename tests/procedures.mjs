import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
try {
  for (const width of [1440, 820, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on("pageerror", (e) => {
      errors.push(e);
      console.error(e);
    });
    page.setDefaultTimeout(5000);
    await page.goto(process.env.TEST_URL ?? "http://localhost:5173");
    await page.waitForSelector(".card");
    await page.waitForTimeout(650);
    const open = () =>
      page.locator(".card").filter({ hasText: "David Miller" }).click();
    await open();
    await page.getByText("Add record").click();
    await page.getByLabel("Category").selectOption("Procedures");
    await page
      .getByPlaceholder("Search or enter a name")
      .fill("Example procedure");
    const date = page.getByLabel("Procedure date");
    await date.fill("2025-01-02");
    const upload = page.getByLabel("Attach document");
    const attach = (buffer) =>
      upload.setInputFiles({
        name: "sample.pdf",
        mimeType: "application/pdf",
        buffer,
      });
    await attach(Buffer.from("invalid"));
    await page.getByText(/matching file contents/).waitFor();
    await attach(Buffer.alloc(5242881));
    await page.getByText(/non-empty file/).waitFor();
    const bytes = Buffer.from("%PDF-1.4\n%%EOF");
    await attach(bytes);
    const download = page.getByRole("button", {
      name: "Download",
      exact: true,
    });
    await download.waitFor();
    await page.getByText("Done").click();
    await page.reload();
    await page.waitForSelector(".card");
    await page.waitForTimeout(650);
    await open();
    const entry = page
      .locator(".entry")
      .filter({ hasText: "Example procedure" });
    if (!(await entry.isVisible()))
      await page.locator("summary").filter({ hasText: "Procedures" }).click();
    await entry.getByText("2025-01-02").click();
    assert.equal(await date.inputValue(), "2025-01-02");
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      download.click(),
    ]);
    assert.deepEqual(readFileSync(await file.path()), bytes);
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByText("Remove file").click();
    await upload.waitFor();
    await page.getByText("Done").click();
    await page.waitForFunction(
      () =>
        new Promise((resolve) => {
          const db = indexedDB.open("kinwell.procedures");
          db.onsuccess = () => {
            const count = db.result
              .transaction("files")
              .objectStore("files")
              .count();
            count.onsuccess = () => resolve(count.result === 0);
            db.result.close();
          };
        }),
    );
    assert.equal(await entry.count(), 1);
    assert.doesNotMatch(await entry.innerText(), /Document attached/);
    assert.deepEqual(errors, []);
    console.log("Procedure passed", width);
    await page.close();
  }
} finally {
  await browser.close();
}
