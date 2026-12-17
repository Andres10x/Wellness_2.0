import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(6500);
  const user = {
    id: "test",
    email: "test@example.com",
    email_confirmed_at: "2026-01-01",
  };
  await page.addInitScript(
    (user) =>
      !sessionStorage.getItem("signedOut") &&
      localStorage.setItem(
        "sb-mock-auth-token",
        JSON.stringify({
          user,
          access_token: "mock",
          refresh_token: "mock",
          expires_at: Date.now() / 1000 + 3600,
        }),
      ),
    user,
  );
  let row = {
    version: 1,
    body: {
      members: [
        {
          id: "7",
          name: "Test",
          role: "You",
          age: 21,
          parents: [],
          entries: [],
        },
      ],
      tasks: [],
    },
  };
  let fail = false;
  await page.route("https://mock.supabase.co/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.pathname.endsWith("/user")) return route.fulfill({ json: user });
    if (!url.pathname.endsWith("/health_trees"))
      return route.fulfill({ json: [] });
    if (req.method() === "GET") return route.fulfill({ json: [row] });
    if (fail)
      return route.fulfill({
        status: 400,
        json: { message: "simulated failure" },
      });
    assert.equal(url.searchParams.get("version"), "eq." + row.version);
    await new Promise((resolve) => setTimeout(resolve, 500));
    row = req.postDataJSON();
    return route.fulfill({ json: [{ version: row.version }] });
  });
  await page.goto("http://localhost:5193/#/prevention");
  const boxes = page.getByRole("checkbox");
  await boxes.nth(0).check();
  await boxes.nth(1).check();
  await boxes.nth(2).check();
  await page.getByText("Saved", { exact: true }).waitFor();
  assert.equal(row.body.tasks.length, 3);
  fail = true;
  await boxes.nth(3).check();
  await page.getByRole("alert").waitFor();
  assert.equal(row.body.tasks.length, 3);
  fail = false;
  await page.getByText("Retry", { exact: true }).click();
  await page.getByText("Saved", { exact: true }).waitFor();
  await page.reload();
  await page.getByText(/4 of 4 completed/).waitFor();
  const menu = page.getByRole("button", { name: "Account menu" });
  await menu.click();
  await page.getByRole("button", { name: "My profile" }).click();
  await page
    .locator(".mine .identity")
    .getByText(/test@example.com/)
    .waitFor();
  await page.getByText("Enter daily totals").click();
  await page.getByLabel("Steps", { exact: true }).fill("6721");
  await page.getByText("Save day").click();
  await page.getByText("Saved", { exact: true }).waitFor();
  assert.equal(row.body.habits[0].steps, 6721);
  await page.getByRole("link", { name: "Preventive care" }).click();
  const logout = page.getByRole("button", { name: "Log out" });
  await menu.click();
  await logout.waitFor();
  await page.keyboard.press("Escape");
  await logout.waitFor({ state: "hidden" });
  await menu.click();
  await page.locator(".brand").click();
  await logout.waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => sessionStorage.setItem("signedOut", "1"));
  await boxes.nth(0).uncheck();
  await menu.click();
  await logout.click();
  await page.getByRole("button", { name: "Sign in", exact: true }).waitFor();
  assert.equal(row.body.tasks.length, 3);
} finally {
  await browser.close();
}
