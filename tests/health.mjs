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
    if (process.env.CAPTURE)
      await page.screenshot({ path: "/tmp/kin" + width + ".png" });
    assert.equal(await page.locator(".card").count(), 8);
    if (width === 1440) {
      const card = page.locator(".card").first();
      const box = await card.boundingBox();
      const x = box.x + 40,
        y = box.y + 40;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 40, y + 35, { steps: 10 });
      await page.mouse.up();
      assert.ok((await card.boundingBox()).x > box.x + 20);
      await page.waitForFunction(
        () => JSON.parse(localStorage.getItem("kinwell.demo.v1"))?.positions,
      );
      await page.reload();
      await card.waitFor();
      await page.waitForTimeout(650);
      assert.ok((await card.boundingBox()).x > box.x + 10);
      await page.getByText("Auto layout").click();
      await page.waitForTimeout(350);
      assert.ok(Math.abs((await card.boundingBox()).x - box.x) < 3);
    }
    await page.locator(".card").filter({ hasText: "David Miller" }).click();
    await page.getByText("Add record").click();
    await page.getByPlaceholder("Search or enter a name").fill("Eczema");
    await page.getByLabel("Is the age").selectOption("yes");
    await page.getByLabel("Age at first record", { exact: true }).fill("22");
    await page.getByLabel("Current status").selectOption("Past");
    await page
      .locator("dialog [role=status]")
      .filter({ hasText: "Saved" })
      .waitFor();
    await page.getByLabel("Notes").fill("Updated");
    await page
      .locator("dialog [role=status]")
      .filter({ hasText: "Saved" })
      .waitFor();
    await page.keyboard.press("Escape");
    await page.getByText("First recorded at age 22 · Past").waitFor();
    await page.reload();
    await page.getByRole("link", { name: "Health records" }).click();
    await page.getByLabel("Search records").fill("eczema");
    assert.equal(await page.locator(".row").count(), 1);
    await page.getByText("Preventive care").click();
    await page.locator("input").first().check();
    await page.getByText("Family tree", { exact: true }).first().click();
    await page.getByText("Add member").click();
    await page.getByLabel("Full name").fill("Test Child");
    await page.getByLabel("Age", { exact: true }).fill("3");
    const relationship = page.getByRole("combobox", {
      name: "Relationship to you",
    });
    assert.equal(await relationship.inputValue(), "");
    await page.getByText("Done").click();
    assert.equal(
      await relationship.evaluate((el) => el.validity.valueMissing),
      true,
    );
    await relationship.selectOption("Child");
    await page
      .locator("dialog [role=status]")
      .filter({ hasText: "Saved" })
      .waitFor();
    await page.locator("fieldset").getByText("Emma Miller").click();
    await page.getByText("Done").click();
    await page.locator(".card").filter({ hasText: "Test Child" }).waitFor();
    assert.equal(await page.locator(".card").count(), 9);
    await page.getByLabel("Edit profile").click();
    assert.equal(await relationship.inputValue(), "Child");
    await relationship.selectOption("Son");
    await page
      .locator("dialog [role=status]")
      .filter({ hasText: "Saved" })
      .waitFor();
    await page.reload();
    await page
      .locator(".card")
      .filter({ hasText: "Test Child" })
      .filter({ hasText: "Son" })
      .waitFor();
    await page.getByLabel("My profile").click();
    await page.getByLabel("Edit profile").click();
    assert.equal(await relationship.isDisabled(), true);
    assert.equal(await relationship.inputValue(), "You");
    assert.deepEqual(errors, []);
    console.log(width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
}
