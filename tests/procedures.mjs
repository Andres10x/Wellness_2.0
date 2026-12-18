import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const categories = [
  "Conditions",
  "Medications",
  "Allergies",
  "Procedures",
  "Immunizations",
];
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
try {
  for (const width of [1440, 820, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e));
    page.setDefaultTimeout(8000);
    await page.goto(process.env.TEST_URL ?? "http://localhost:5173");
    await page.waitForSelector(".card");
    await page.waitForTimeout(650);
    await page.locator(".card").filter({ hasText: "David Miller" }).click();
    const dialog = page.getByRole("dialog");
    const documentDate = dialog.getByLabel("Document date");
    const procedureDate = dialog.getByLabel("Procedure date");
    const upload = dialog.getByLabel("Attach document");
    const attach = (buffer) =>
      upload.setInputFiles({
        name: "sample.pdf",
        mimeType: "application/pdf",
        buffer,
      });
    const download = dialog.getByRole("button", {
      name: "Download",
      exact: true,
    });
    const done = async () => {
      await dialog.getByText("Done").click();
      await dialog.waitFor({ state: "detached" });
    };
    const bytes = (category) =>
      Buffer.from("%PDF-1.4\n%" + category + "\n%%EOF");
    const day = (i) => "2025-02-0" + (i + 1);
    for (const [i, category] of categories.entries()) {
      await page.getByText("Add record").click();
      await dialog.getByLabel("Category").selectOption(category);
      await dialog
        .getByPlaceholder("Search or enter a name")
        .fill("Example " + category);
      if (category === "Conditions") {
        await dialog.getByLabel("Is the age").selectOption("no");
        await dialog.getByLabel("Current status").selectOption("Past");
      }
      if (category === "Procedures") {
        await procedureDate.fill("2025-01-02");
        await attach(Buffer.from("invalid"));
        await dialog.getByText(/matching file contents/).waitFor();
        await attach(Buffer.alloc(5242881));
        await dialog.getByText(/non-empty file/).waitFor();
      } else {
        assert.equal(await procedureDate.count(), 0);
      }
      await documentDate.fill(day(i));
      await attach(bytes(category));
      await download.waitFor();
      assert.ok(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      );
      await done();
    }
    await page.reload();
    await page.getByRole("link", { name: "Health records" }).click();
    const search = page.getByLabel("Search records");
    for (const [i, category] of categories.entries()) {
      await search.fill(day(i));
      const row = page.locator(".open-record");
      assert.equal(await row.count(), 1);
      assert.match(await row.innerText(), /Document attached/);
      await row.click();
      const entry = page
        .locator(".entry")
        .filter({ hasText: "Example " + category });
      await entry.getByText(day(i), { exact: false }).click();
      assert.equal(await documentDate.inputValue(), day(i));
      if (category === "Procedures")
        assert.equal(await procedureDate.inputValue(), "2025-01-02");
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        download.click(),
      ]);
      assert.deepEqual(readFileSync(await file.path()), bytes(category));
      await documentDate.fill("2025-04-30");
      page.once("dialog", (d) => d.accept());
      await dialog.getByText("Remove file").click();
      await upload.waitFor();
      await done();
      await entry.getByText(/Document date · 2025-04-30/).waitFor();
      assert.doesNotMatch(await entry.innerText(), /Document attached/);
      await page.locator("aside").getByLabel("Close profile").click();
    }
    await search.fill("2025-04-30");
    assert.equal(await page.locator(".open-record").count(), categories.length);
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
    assert.deepEqual(errors, []);
    console.log("All five medical history categories passed", width);
    await page.close();
  }
} finally {
  await browser.close();
}
