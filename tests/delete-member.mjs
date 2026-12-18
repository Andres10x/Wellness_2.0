import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const url = process.env.TEST_URL ?? "http://localhost:5173/";
const errors = [];
async function open(width) {
  const page = await browser.newPage({ viewport: { width, height: 850 } });
  page.setDefaultTimeout(7000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url);
  await page.locator(".card").first().waitFor();
  const card = (name) => page.locator(".card").filter({ hasText: name });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const dialog = page.getByRole("dialog");
  const tree = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("kinwell.demo.v1")));
  return { page, card, button, dialog, tree };
}
try {
  for (const width of [1440, 390]) {
    const { page, card, button, dialog, tree } = await open(width);
    await card("Emma Miller").click();
    assert.equal(await button("Delete family member").count(), 0);
    if (width < 960)
      await page.locator("aside").getByLabel("Close profile").click();
    await card("David Miller").click();
    await page.locator(".entry").getByText("Hypertension").click();
    await page.getByLabel("Attach document").setInputFiles({
      name: "sample.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF"),
    });
    await button("Download").waitFor();
    await button("Done").click();
    const before = await tree();
    await button("Delete family member").click();
    await dialog.getByText(/David Miller/).waitFor();
    assert.match(await dialog.innerText(), /1 record · 1 file/);
    assert.match(
      await dialog.innerText(),
      /2 profiles list this person as a parent/,
    );
    assert.ok(
      await button("Cancel").evaluate((el) => el === document.activeElement),
    );
    assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
    if (process.env.CAPTURE)
      await dialog.screenshot({ path: "../delete-" + width + ".png" });
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    assert.deepEqual(await tree(), before);
    await button("Delete family member").click();
    await button("Delete member").click();
    await dialog.waitFor({ state: "detached" });
    await card("David Miller").waitFor({ state: "detached" });
    assert.equal(await page.locator(".card").count(), 7);
    assert.match(await page.locator(".card.picked").innerText(), /Emma Miller/);
    await page.waitForFunction(
      () =>
        new Promise((resolve) => {
          const db = indexedDB.open("kinwell.procedures");
          db.onsuccess = () => {
            const query = db.result
              .transaction("files")
              .objectStore("files")
              .count();
            query.onsuccess = () => resolve(!query.result);
            db.result.close();
          };
        }),
    );
    await page.reload();
    await card("Emma Miller").waitFor();
    assert.equal(await card("David Miller").count(), 0);
    const saved = await tree();
    assert.ok(
      saved.members.every((m) => m.id !== "5" && !m.parents.includes("5")),
    );
    assert.deepEqual(saved.members.find((m) => m.id === "7").parents, ["6"]);
    await page.getByRole("link", { name: "Health records" }).click();
    await page.getByLabel("Search records").fill("David Miller");
    assert.equal(await page.locator(".open-record").count(), 0);
    await page.close();
    console.log(
      width,
      "cancel, self protection, parent deletion, file cleanup and reload passed",
    );
  }

  for (const connected of [false, true]) {
    const { page, card, button, dialog, tree } = await open(390);
    // An invitation arrived in a different tab while the tree was open.
    await page.evaluate(
      (connected) =>
        localStorage.setItem(
          "kinwell.demo.links.v1",
          JSON.stringify([
            {
              id: crypto.randomUUID(),
              from: "emma@example.com",
              to: "ethan@example.com",
              member: "8",
              other: connected ? "8" : undefined,
              expires: Date.now() + 60000,
            },
          ]),
        ),
      connected,
    );
    await card("Ethan Miller").click();
    await button("Delete family member").click();
    await button("Delete member").click();
    await dialog.getByRole("alert").waitFor();
    await button(connected ? "Disconnect" : "Cancel invitation").dblclick();
    await button("Delete member").waitFor();
    assert.ok(await card("Ethan Miller").count());
    await button("Cancel").click();
    await dialog.waitFor({ state: "detached" });
    await button("Delete family member").click();
    await button("Delete member").click();
    await dialog.waitFor({ state: "detached" });
    await page.reload();
    await card("Emma Miller").waitFor();
    assert.equal(await card("Ethan Miller").count(), 0);
    assert.ok(!(await tree()).members.some((m) => m.id === "8"));
    assert.equal(
      await page.evaluate(() => localStorage.getItem("kinwell.demo.links.v1")),
      "[]",
    );
    await page.close();
    console.log(
      connected ? "Connected" : "Pending",
      "link change and separate confirmation passed",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
