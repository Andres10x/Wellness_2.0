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
  const pending = [];
  let deliveries = 0;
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
    if (path === "/rest/v1/rpc/kin_connections") {
      const { op, person, address } = request.postDataJSON();
      if (op === "invite")
        pending.push({
          member: person,
          email: address,
          id: "invitation",
          state: "Pending",
        });
      return send(pending);
    }
    if (path === "/functions/v1/family-invitation") {
      assert.deepEqual(request.postDataJSON(), { invitation: "invitation" });
      deliveries++;
      if (deliveries === 1)
        return route.fulfill({ status: 503, json: { result: "unconfigured" } });
      return send({ result: "accepted" });
    }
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
  row.body.members.push({
    ...row.body.members[0],
    id: "8",
    name: "Relative",
    role: "Cousin",
  });
  await p.reload();
  await p.getByRole("button", { name: "Family links", exact: true }).click();
  await p.getByLabel("Family member").selectOption("8");
  await p.getByLabel("Relative’s email").fill("relative@example.com");
  await p.getByText("Create and email invitation").click();
  await p.getByText(/Email delivery is unconfirmed/).waitFor();
  assert.match(
    await p.getByText("Open draft in email app").getAttribute("href"),
    /^mailto:relative%40example.com/,
  );
  await p.getByText("Send invitation email").click();
  await p.getByText(/Email accepted for delivery/).waitFor();
  assert.equal(deliveries, 2);
  assert.equal(pending.length, 1);
  console.log("Mock Supabase login, onboarding and reload passed");
} finally {
  await browser.close();
}
