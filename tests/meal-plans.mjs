import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const base = process.env.TEST_URL ?? "http://localhost:5173/";
const errors = [];
const sample = {
  members: [
    {
      id: "7",
      name: "Demo Adult",
      age: 31,
      role: "You",
      parents: [],
      entries: [
        { name: "Hypertension", group: "Conditions", detail: "" },
        { name: "Milk and eggs", group: "Allergies", detail: "" },
        { name: "Metformin", group: "Medications", detail: "" },
      ],
    },
    {
      id: "2",
      name: "Other Person",
      age: 66,
      role: "Mother",
      parents: [],
      entries: [
        { name: "Chronic kidney disease", group: "Conditions", detail: "" },
      ],
    },
  ],
  tasks: ["Saved task"],
};
try {
  for (const width of [1360, 820, 390, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    page.setDefaultTimeout(8000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (req) => {
      if (
        new URL(req.url()).protocol.startsWith("http") &&
        new URL(req.url()).origin !== new URL(base).origin
      )
        errors.push("Unexpected external request");
    });
    await page.addInitScript((data) => {
      if (!localStorage.getItem("kinwell.demo.v1"))
        localStorage.setItem("kinwell.demo.v1", JSON.stringify(data));
    }, sample);
    const button = (name) => page.getByRole("button", { name, exact: true });
    const click = async (name) => button(name).click();
    const dialog = page.getByRole("dialog");
    await page.goto(base);
    await page.getByRole("link", { name: "Meal plans" }).click();
    await page.waitForURL(base + "meal-plans/");
    await page.getByText("Blood pressure", { exact: true }).waitFor();
    await page.getByText(/pharmacist/).waitFor();
    const articles = page.getByRole("article");
    assert.equal(await articles.count(), 3);
    const today = page.locator('[aria-current="date"]');
    assert.equal(await today.getAttribute("aria-pressed"), "true");
    const checkSize = async () => {
      const overflow = await page.evaluate(() =>
        [
          document.body,
          ...document.querySelectorAll(
            "header,nav,.planner,article,dialog[open]",
          ),
        ]
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.tagName),
      );
      assert.deepEqual(overflow, []);
    };
    await checkSize();
    const week = await page.locator(".week h2").innerText();
    await click("Next week");
    assert.notEqual(await page.locator(".week h2").innerText(), week);
    await click("Previous week");
    await page.locator(".dates button").first().click();
    await click("Today");
    assert.equal(await today.getAttribute("aria-pressed"), "true");
    await click("View breakfast recipe");
    await dialog.getByText("Preparation").waitFor();
    await checkSize();
    await page.keyboard.press("Escape");
    await click("Swap lunch");
    await checkSize();
    const main = articles.nth(1).locator("h3");
    const initial = await main.innerText();
    await dialog.locator(".option").first().click();
    const chosen = await main.innerText();
    assert.notEqual(chosen, initial);
    await page.reload();
    assert.equal(await main.innerText(), chosen);
    await click("Preferences");
    await checkSize();
    assert.ok(await dialog.getByLabel("Eggs").isDisabled());
    await dialog.getByLabel("Eating style").selectOption("Plant-based");
    await dialog.getByLabel("Plain firm tofu").check();
    await click("Save preferences");
    await page.reload();
    await page.getByText(/Plant-based ·/).waitFor();
    await click("Grocery list");
    await checkSize();
    assert.doesNotMatch(
      await dialog.innerText(),
      /Salmon|Chicken|tofu|eggs|yoghurt/i,
    );
    await dialog.getByRole("checkbox").first().check();
    await dialog.getByText(/1 of \d+ picked up/).waitFor();
    await click("Close dialog");
    const saved = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("kinwell.demo.v1")),
    );
    assert.deepEqual(saved.members, sample.members);
    assert.deepEqual(saved.tasks, sample.tasks);
    assert.equal(saved.mealSettings.swaps[0].recipe, chosen);
    if (width === 1360) {
      await page.locator("summary").click();
      await click("Review my allergies");
      await click("Add record");
      await dialog.getByLabel("Category").selectOption("Allergies");
      await dialog.getByLabel("Record name").fill("Unknown food");
      await click("Done");
      await page
        .getByRole("complementary")
        .getByRole("button", { name: "Close profile" })
        .click();
      await page.getByText(/cannot match/).waitFor();
      assert.equal(await articles.count(), 0);
      assert.equal(await button("Grocery list").count(), 0);
      await page.evaluate(() =>
        sessionStorage.setItem("demo-person", "ethan@example.com"),
      );
      await page.reload();
      await page.getByText(/Mixed ·/).waitFor();
      assert.equal(await articles.count(), 3);
      assert.doesNotMatch(
        await page.locator("main").innerText(),
        /Unknown food|Blood pressure/,
      );
    }
    await page.close();
    console.log(
      width,
      "meal plans, preferences, swaps, grocery list and filters passed",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
