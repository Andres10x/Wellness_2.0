import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(7000);
  const user = {
    id: crypto.randomUUID(),
    email: "sample@example.com",
    email_confirmed_at: new Date().toISOString(),
    aud: "authenticated",
    app_metadata: {},
    user_metadata: {},
  };
  let row;
  await p.route("https://kinwell.invalid/**", async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname;
    const send = (json) => route.fulfill({ json });
    if (path === "/auth/v1/token")
      return send({
        access_token: "test-access",
        refresh_token: "test-refresh",
        expires_in: 3600,
        token_type: "bearer",
        user,
      });
    if (path === "/auth/v1/user") return send(user);
    if (path === "/rest/v1/health_trees") {
      if (request.method() === "GET") return send(row ? [row] : []);
      row = request.postDataJSON();
      return send([{ version: row.version }]);
    }
    if (path === "/rest/v1/rpc/kin_connections") return send([]);
    return route.abort();
  });
  await p.goto("http://localhost:5188/");
  await p.getByLabel("Email").fill(user.email);
  await p.getByLabel("Password").fill("test-value");
  await p.getByText("Sign in", { exact: true }).click();
  await p.getByLabel("Your display name").fill("Test Account");
  await p.getByLabel("Age").fill("41");
  await p.getByText("Start my tree").click();
  await p.locator(".card").waitFor();
  assert.equal(row.owner, user.id);
  assert.equal(row.body.members.length, 1);
  await p.reload();
  await p.locator(".card").filter({ hasText: "Test Account" }).waitFor();
  assert.equal(
    await p.evaluate(() => localStorage.getItem("kinwell.demo.v1")),
    null,
  );
  console.log("Mock Supabase login, onboarding and reload passed");
} finally {
  await browser.close();
}
