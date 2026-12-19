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
  let connected;
  let sharedRequests = 0;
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
    if (path === "/rest/v1/rpc/kin_shared") {
      sharedRequests++;
      return send({
        viewerId: "me",
        role: "Viewer",
        medical: false,
        version: 1,
        members: [
          { id: "7", name: "Owner", parents: [], role: "You", entries: [] },
          {
            id: "me",
            name: "Recipient",
            parents: [],
            role: "Sibling",
            entries: [],
          },
          {
            id: "a",
            name: "Shared Aunt",
            parents: [],
            role: "Aunt",
            entries: [],
          },
        ],
      });
    }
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
      return send([connected ?? invitation]);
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
  await click("Account menu");
  const menu = p.locator(".dropdown button");
  await menu.first().waitFor();
  assert.equal(await menu.count(), 3);
  assert.match(await menu.nth(0).innerText(), /My profile/);
  assert.match(await menu.nth(1).innerText(), /Family links/);
  assert.match(await menu.nth(2).innerText(), /Log out/);
  await click("Family links");
  await p.waitForURL("**/family-links/");
  await p.getByRole("heading", { name: "Family links" }).waitFor();
  assert.equal(await p.locator("dialog[open]").count(), 0);
  if (process.env.LEGACY_LINKS)
    await p.getByText(/Profile sharing is unavailable/).waitFor();
  await click("Enter sender details manually");
  await click("Close dialog");
  await click("Enter sender details manually");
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
  await p
    .locator(".linkbox")
    .filter({ hasText: "Test Relative" })
    .getByText("Connected", { exact: true })
    .waitFor();
  assert.equal(accepts, 2);
  connected = {
    ...invitation,
    member: row.body.members[1].id,
    state: "Connected",
    access: { ...invitation.access, role: "Viewer", all: true },
  };
  await p.getByRole("link", { name: "Family tree" }).click();
  await p.waitForURL("http://localhost:5188/");
  await p.reload();
  const cards = p.locator(".card");
  await cards.filter({ hasText: "Test Relative" }).waitFor();
  if (!process.env.LEGACY_LINKS) {
    await cards.filter({ hasText: "Shared Aunt" }).waitFor();
    assert.equal(await cards.count(), 3);
  }
  assert.equal(row.body.members.length, 2);
  connected.access = invitation.access;
  row.body.members.pop();
  await p.reload();
  await cards.filter({ hasText: "Linked relative" }).waitFor();
  await p.waitForFunction(
    () => document.querySelectorAll(".card").length === 2,
  );
  await p.reload();
  await cards.filter({ hasText: "Linked relative" }).waitFor();
  assert.equal(row.body.members.length, 2);
  assert.equal(row.body.members[1].id, connected.member);
  assert.equal(sharedRequests, process.env.LEGACY_LINKS ? 0 : 1);
  const before = structuredClone(row);
  await p.getByRole("link", { name: "Meal plans" }).click();
  await click("Preferences");
  await p.getByLabel("Eating style").selectOption("Vegetarian");
  const write = p.waitForRequest(
    (r) => r.method() === "PATCH" && r.url().includes("/rest/v1/health_trees"),
  );
  await click("Save preferences");
  const params = new URL((await write).url()).searchParams;
  assert.equal(params.get("owner"), "eq." + user.id);
  assert.equal(params.get("version"), "eq." + before.version);
  await p.getByText("Saved", { exact: true }).waitFor();
  assert.deepEqual(row.body.members, before.body.members);
  assert.equal(row.body.mealSettings.style, "Vegetarian");
  await p.reload();
  await p.getByText(/Vegetarian ·/).waitFor();
  await p.getByRole("link", { name: "Fitness" }).click();
  await click("Set goal");
  await p.getByLabel("My goal").selectOption("Build endurance");
  const prevVersion = row.version;
  const update = p.waitForRequest(
    (r) => r.method() === "PATCH" && r.url().includes("/rest/v1/health_trees"),
  );
  await click("Save goal");
  const scope = new URL((await update).url()).searchParams;
  assert.equal(scope.get("owner"), "eq." + user.id);
  assert.equal(scope.get("version"), "eq." + prevVersion);
  await p.getByText("Saved", { exact: true }).waitFor();
  await click("Log workout");
  await p.getByLabel("Duration in minutes").fill("12");
  await click("Save workout");
  await p.getByRole("dialog").waitFor({ state: "hidden" });
  assert.deepEqual(row.body.members, before.body.members);
  assert.equal(row.body.mealSettings.style, "Vegetarian");
  assert.equal(row.body.fitness.target.goal, "Build endurance");
  assert.equal(row.body.fitness.workouts[0].seconds, 720);
  await p.reload();
  await p.getByText("Walking · 12 min", { exact: true }).waitFor();
  console.log(
    "Mock sign-in, onboarding, invitation acceptance, private meal and workout settings passed",
  );
} finally {
  await browser.close();
}
