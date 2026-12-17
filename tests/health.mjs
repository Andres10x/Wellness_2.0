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
    assert.equal(await page.locator(".life-status").count(), 0);
    const flip = page.getByRole("button", { name: "Flip generations" });
    const you = page.locator(".card").filter({ hasText: "Emma Miller" });
    const parent = page.locator(".card").filter({ hasText: "David Miller" });
    const colour = (card) =>
      card.evaluate((el) => getComputedStyle(el).backgroundColor);
    const opacity = (card) =>
      card.evaluate((el) => getComputedStyle(el).opacity);
    assert.equal(await opacity(you), "1");
    const familyColour = await colour(you);
    assert.notEqual(familyColour, "rgb(255, 255, 255)");
    assert.equal(await colour(parent), familyColour);
    assert.notEqual(
      await colour(page.locator(".card").filter({ hasText: "Rose Miller" })),
      await colour(page.locator(".card").filter({ hasText: "Alice Clark" })),
    );
    const canvas = await page.locator(".vue-flow").boundingBox();
    const centre = await you.boundingBox();
    assert.ok(
      Math.abs(centre.x + centre.width / 2 - canvas.x - canvas.width / 2) < 2,
    );
    assert.ok(
      Math.abs(centre.y + centre.height / 2 - canvas.y - canvas.height / 2) < 2,
    );
    const connectors = page.locator(".tree .vue-flow__edge-path");
    const indirect = page.locator(".relative-link .vue-flow__edge-path");
    async function checkLinks(count) {
      await page.waitForFunction(
        (n) =>
          document.querySelectorAll(".tree .vue-flow__edge-path").length === n,
        count,
      );
      assert.ok(
        await connectors.evaluateAll((paths) =>
          paths.every(
            (p) =>
              p.getTotalLength() > 0 &&
              p.getAttribute("d")?.includes("C") &&
              getComputedStyle(p).stroke !== "none" &&
              parseFloat(getComputedStyle(p).strokeWidth) >= 2,
          ),
        ),
      );
    }
    await checkLinks(8);
    const originalPath = await connectors.first().getAttribute("d");
    assert.ok((await parent.boundingBox()).y < centre.y);
    await flip.click();
    await page.waitForFunction(
      (d) =>
        document
          .querySelector(".tree .vue-flow__edge-path")
          .getAttribute("d") !== d,
      originalPath,
    );
    assert.equal(await flip.getAttribute("aria-pressed"), "true");
    assert.ok((await parent.boundingBox()).y > centre.y);
    await flip.click();
    assert.ok((await parent.boundingBox()).y < centre.y);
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
    await page.getByLabel("Full name").fill("Test Miller Clark");
    const birth = page.getByLabel("Date of birth");
    await birth.fill("9999-12-31");
    assert.ok(await birth.evaluate((el) => el.validity.rangeOverflow));
    await birth.fill("2020-07-14");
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
    await checkLinks(9);
    await indirect.waitFor({ state: "attached" });
    await relationship.selectOption("Cousin");
    await indirect.waitFor({ state: "detached" });
    await checkLinks(8);
    assert.equal(await page.locator(".family-key .indirect").count(), 0);
    const mother = page.getByLabel("Mom’s name");
    const father = page.getByLabel("Dad’s name");
    await mother.selectOption("7");
    assert.ok(await father.locator('option[value="7"]').isDisabled());
    await page.getByText("Done").click();
    await page
      .locator(".card")
      .filter({ hasText: "Test Miller Clark" })
      .waitFor();
    assert.equal(await page.locator(".card").count(), 9);
    await indirect.waitFor({ state: "detached" });
    await checkLinks(9);
    await page.getByLabel("Edit profile").click();
    assert.equal(await relationship.inputValue(), "Cousin");
    assert.equal(await mother.inputValue(), "7");
    await father.selectOption("8");
    const status = page.getByRole("combobox", { name: "Life status" });
    const cause = page.getByLabel("Cause of death", { exact: true });
    assert.equal(await cause.count(), 0);
    await status.selectOption("Deceased");
    await cause.fill("  coronary   artery disease  ");
    const death = page.getByLabel("Date of death");
    await death.fill("2019-07-14");
    assert.equal(
      await death.evaluate((el) => el.validity.rangeUnderflow),
      true,
    );
    await death.fill("2024-07-13");
    await relationship.selectOption("Son");
    await page
      .locator("dialog [role=status]")
      .filter({ hasText: "Saved" })
      .waitFor();
    await page.reload();
    await page
      .locator(".card")
      .filter({ hasText: "Test Miller Clark" })
      .filter({ hasText: "Son" })
      .waitFor();
    const child = page
      .locator(".card")
      .filter({ hasText: "Test Miller Clark" });
    await checkLinks(10);
    assert.ok((await child.boundingBox()).y > (await you.boundingBox()).y);
    await flip.click();
    assert.ok((await child.boundingBox()).y < (await you.boundingBox()).y);
    assert.ok((await parent.boundingBox()).y > (await you.boundingBox()).y);
    assert.equal(await child.locator(".life-status").innerText(), "Deceased");
    assert.equal(await opacity(child), "0.8");
    if (width === 1440) {
      const search = page.getByLabel("Search family or condition");
      await search.fill("Emma Miller");
      assert.equal(await opacity(child), "0.33");
      await search.clear();
      assert.equal(await opacity(child), "0.8");
      await page.getByRole("link", { name: "Health records" }).click();
      await page.getByLabel("Search records").fill("coronary");
      await page
        .locator(".row")
        .filter({ hasText: "Reported cause of death" })
        .filter({ hasText: "Test Miller Clark" })
        .waitFor();
      await page.getByText("Family tree", { exact: true }).first().click();
    }
    const split = await child.evaluate(
      (el) => getComputedStyle(el).backgroundImage,
    );
    const clarkColour = await colour(
      page.locator(".card").filter({ hasText: "Alice Clark" }),
    );
    assert.equal(
      split,
      `linear-gradient(90deg, ${familyColour} 50%, ${clarkColour} 50%)`,
    );
    await child.click();
    await page.locator("aside").getByText("Coronary artery disease").waitFor();
    await page
      .locator("aside")
      .getByText(/Deceased · Age at death 3/)
      .waitFor();
    await page.getByLabel("Edit profile").click();
    assert.equal(await status.inputValue(), "Deceased");
    assert.equal(await birth.inputValue(), "2020-07-14");
    assert.equal(await death.inputValue(), "2024-07-13");
    assert.equal(await cause.inputValue(), "Coronary artery disease");
    await status.selectOption("Alive");
    assert.equal(await death.count(), 0);
    await page
      .getByRole("combobox", { name: "Surname colours" })
      .selectOption({ label: "One · Clark" });
    assert.equal(await cause.count(), 0);
    assert.equal(await page.getByLabel("Mom’s name").inputValue(), "7");
    assert.equal(await page.getByLabel("Dad’s name").inputValue(), "8");
    await page.getByText("Done").click();
    await child.getByText("Alive").waitFor();
    assert.equal(await opacity(child), "1");
    assert.equal(await colour(child), clarkColour);
    assert.ok(
      await page.evaluate(() => {
        const member = JSON.parse(
          localStorage.getItem("kinwell.demo.v1"),
        ).members.find((m) => m.name === "Test Miller Clark");
        return (
          !member.causeOfDeath &&
          !member.deathDate &&
          member.birthDate === "2020-07-14"
        );
      }),
    );
    if (width <= 960)
      await page.locator("aside").getByLabel("Close profile").click();
    await page.getByLabel("Account menu").click();
    await page.getByRole("button", { name: "My profile" }).click();
    await page.waitForURL("**/#/profile");
    await page.getByLabel("Edit profile").click();
    assert.equal(await page.getByLabel("Mom’s name").inputValue(), "6");
    assert.equal(await page.getByLabel("Dad’s name").inputValue(), "5");
    assert.ok(await mother.locator('option[value="7"]').isDisabled());
    const descendant = father
      .locator("option")
      .filter({ hasText: "Test Miller Clark" });
    assert.ok(await descendant.isDisabled());
    assert.match(await descendant.innerText(), /Already a descendant/);
    assert.equal(await father.locator("option").count(), 10);
    assert.equal(await relationship.isDisabled(), true);
    assert.equal(await relationship.inputValue(), "You");
    if (width === 1440) {
      await page.getByLabel("Full name").fill("Emma Example");
      await page.getByText("Done").click();
      await page.getByRole("link", { name: "Family tree" }).click();
      assert.notEqual(
        await colour(page.locator(".card").filter({ hasText: "Emma Example" })),
        familyColour,
      );
      await child.click();
      await page.getByLabel("Edit profile").click();
      assert.match(
        await mother.locator("option:checked").innerText(),
        /Emma Example/,
      );
      await father.selectOption("");
      await page.getByText("Done").click();
      await page.waitForFunction(
        () =>
          JSON.parse(localStorage.getItem("kinwell.demo.v1")).members.find(
            (m) => m.name === "Test Miller Clark",
          ).parents.length === 1,
      );
      await checkLinks(9);
    }
    assert.deepEqual(errors, []);
    console.log(width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
}
