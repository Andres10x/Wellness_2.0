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
  const invitation = {
    id: crypto.randomUUID(),
    email: "relative@example.com",
    member: null,
    state: "Incoming",
    manager: false,
    access: { role: "Private", all: false, ids: [], medical: false },
  };
  let accepts = 0;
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
    if (path === "/rest/v1/rpc/kin_access" && process.env.LEGACY_LINKS)
      return route.fulfill({
        status: 404,
        json: { code: "PGRST202", message: "Function unavailable" },
      });
    if (
      path ===
      (process.env.LEGACY_LINKS
        ? "/rest/v1/rpc/kin_connections"
        : "/rest/v1/rpc/kin_access")
    ) {
      const { op, person, link } = request.postDataJSON();
      if (op === "accept") {
        assert.equal(link, invitation.id);
        assert.equal(row.body.members.length, 2);
        assert.equal(person, row.body.members[1].id);
        accepts++;
        if (accepts === 1)
          return route.fulfill({ status: 409, json: { message: "retry" } });
        return send([{ ...invitation, member: person, state: "Connected" }]);
      }
      return send([invitation]);
    }
    return route.abort();
  });
  await p.goto("http://localhost:5188/");
  await p.getByLabel("Email").fill(user.email);
  await p.getByLabel("Password").fill("test-value");
  await p.getByText("Sign in", { exact: true }).click();
  await p.getByLabel("Your display name").fill("Test Account");
  await p.getByLabel("Date of birth").fill("1985-01-01");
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
  await p.setViewportSize({ width: 390, height: 850 });
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("Family links");
  if (process.env.LEGACY_LINKS)
    await p.getByText(/Profile sharing is unavailable/).waitFor();
  await click("Add member to accept");
  await click("Close dialog");
  await click("Add member to accept");
  await p.getByLabel("Full name").fill("Test Relative");
  await p.getByLabel("Date of birth").fill("1987-02-28");
  await p
    .getByRole("combobox", { name: "Relationship to you" })
    .selectOption("Brother");
  await click("Done");
  await p.getByText("Accept invitation", { exact: true }).waitFor();
  assert.equal(
    await p.getByLabel("Who is this").inputValue(),
    row.body.members[1].id,
  );
  assert.equal(accepts, 0);
  await click("Accept invitation");
  await p.getByText(/Request failed/).waitFor();
  await click("Accept invitation");
  await p.getByText(/Connected · Test Relative/).waitFor();
  assert.equal(accepts, 2);
  console.log(
    "Mock sign-in, onboarding, invitation profile, retry and acceptance passed",
  );
} finally {
  await browser.close();
}
