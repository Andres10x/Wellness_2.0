import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const base = "http://localhost:5191/Wellness_2.0/";
  await page.route("https://mock.supabase.co/**", (route) =>
    route.fulfill({ json: {} }),
  );
  await page.goto(base + "#error=access_denied&error_code=otp_expired");
  await page.getByText(/link expired/).waitFor();
  assert.equal(page.url(), base);
  await page.getByLabel("Email", { exact: true }).fill("test@example.com");
  const request = page.waitForRequest(
    "https://mock.supabase.co/auth/v1/resend**",
  );
  await page.getByText("Resend confirmation email").click();
  const req = await request;
  assert.equal(new URL(req.url()).searchParams.get("redirect_to"), base);
  assert.equal(req.postDataJSON().type, "signup");
  await page.getByText(/newest email/).waitFor();

  // Two isolated browser sessions can bookmark the same page. Only the
  // authenticated owner should be requested, including after a reload.
  const recordsURL = base + "records/";
  for (const name of ["Alex", "Sam"]) {
    const session = await browser.newPage();
    session.setDefaultTimeout(10000);
    const user = {
      id: crypto.randomUUID(),
      email: name.toLowerCase() + "@example.com",
      email_confirmed_at: new Date().toISOString(),
    };
    const member = {
      id: "7",
      name,
      role: "You",
      parents: [],
      entries: [{ group: "Procedures", name: name + " visit", detail: "" }],
    };
    await session.route("https://mock.supabase.co/**", (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/auth/v1/user")
        return route.fulfill({ json: user });
      if (url.pathname === "/rest/v1/health_trees") {
        assert.equal(url.searchParams.get("owner"), "eq." + user.id);
        return route.fulfill({
          json: [{ version: 1, body: { members: [member], tasks: [] } }],
        });
      }
      return route.fulfill({ json: [] });
    });
    await session.goto(
      base +
        "#access_token=mock&refresh_token=mock&expires_in=3600&token_type=bearer&type=signup",
    );
    await session.locator(".card").filter({ hasText: name }).waitFor();
    assert.equal(session.url(), base);
    await session.getByRole("link", { name: "Health records" }).click();
    await session.waitForURL(recordsURL);
    await session.reload();
    await session.locator(".open-record").waitFor();
    assert.deepEqual(
      await session.locator(".open-record b").allTextContents(),
      [name + " visit"],
    );
    assert.equal(session.url(), recordsURL);
  }
  console.log(
    "Confirmation links and two signed-in sessions using the same URL passed",
  );
} finally {
  await browser.close();
}
