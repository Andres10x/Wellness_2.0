// Mock Supabase login, connection checks, versioned writes and private storage.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const user = {
  id: crypto.randomUUID(),
  email: "demo@example.com",
  email_confirmed_at: new Date().toISOString(),
};
const report = { id: crypto.randomUUID(), format: "pdf", name: "sample.pdf" };
const entry = {
  name: "Checkup",
  group: "Procedures",
  detail: "",
  document: report,
};
const own = {
  id: "7",
  name: "Sample",
  role: "You",
  parents: ["8"],
  momId: "8",
  entries: [],
};
const mom = {
  id: "8",
  name: "Example",
  role: "Mother",
  parents: [],
  entries: [entry],
};
let row = { version: 3, body: { members: [own, mom], tasks: [] } };
let mode = "offline";
let writes = 0;
const removed = [];
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://kinwell.invalid/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const send = (json) => route.fulfill({ json });
    if (url.pathname === "/auth/v1/token")
      return send({
        user,
        access_token: "mock",
        refresh_token: "mock",
        expires_in: 3600,
        token_type: "bearer",
      });
    if (url.pathname === "/auth/v1/user") return send(user);
    if (url.pathname === "/rest/v1/rpc/kin_access") {
      assert.equal(req.postDataJSON().op, "list");
      if (mode === "lookup-failed")
        return route.fulfill({ status: 400, json: { message: "unavailable" } });
      return send([]);
    }
    if (url.pathname === "/rest/v1/health_trees") {
      if (req.method() === "GET") return send([row]);
      assert.equal(req.method(), "PATCH");
      assert.equal(url.searchParams.get("owner"), "eq." + user.id);
      assert.equal(url.searchParams.get("version"), "eq." + row.version);
      writes++;
      if (mode === "offline")
        return route.fulfill({ status: 400, json: { message: "unavailable" } });
      if (mode === "conflict") return send([]);
      row = req.postDataJSON();
      return send([{ version: row.version }]);
    }
    if (
      url.pathname === "/storage/v1/object/procedure-documents" &&
      req.method() === "DELETE"
    ) {
      assert.equal(row.body.members.length, 1);
      removed.push(...req.postDataJSON().prefixes);
      return send([]);
    }
    errors.push(url.pathname);
    return route.abort();
  });
  await page.goto("http://localhost:5188/#/records");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill("fixture-password");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Sign in").click();
  await page.locator(".open-record").click();
  await button("Delete family member").click();
  const dialog = page.getByRole("dialog");
  for (const [failure, warning] of [
    ["lookup-failed", /verify Family links/],
    ["offline", /Changes not saved/],
    ["conflict", /Saved elsewhere/],
  ]) {
    mode = failure;
    await button("Delete member").click();
    await dialog.getByText(warning).waitFor();
    assert.equal(row.body.members.length, 2);
    assert.deepEqual(removed, []);
    assert.equal(await page.locator(".open-record").count(), 1);
  }
  assert.equal(writes, 2);
  await button("Cancel").click();
  await dialog.waitFor({ state: "detached" });
  mode = "success";
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await button("Delete family member").click();
  assert.equal(writes, 2);
  await button("Delete member").click();
  await dialog.waitFor({ state: "detached" });
  await page.getByText("Saved", { exact: true }).waitFor();
  assert.equal(writes, 3);
  assert.equal(row.version, 4);
  assert.deepEqual(row.body.members, [
    { id: "7", name: "Sample", role: "You", parents: [], entries: [] },
  ]);
  assert.deepEqual(removed, [user.id + "/" + report.id + ".pdf"]);
  assert.deepEqual(errors, []);
  console.log(
    "Link lookup failure, write failure, conflict, reconnect, retry and deferred file removal passed",
  );
} finally {
  await browser.close();
}
