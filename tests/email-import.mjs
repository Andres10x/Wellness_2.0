// Browser → mocked auth/REST transport → real migrations in a temporary database.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { chromium } from "playwright-core";

const db = new PGlite();
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
try {
  await db.exec(`create role anon; create role authenticated; create schema auth;
  create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
  create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;
  grant usage on schema auth to authenticated;`);
  for (const file of [
    "20261214000000_households",
    "20261220000000_family_access",
    "20261221000000_shared_tree_positions",
  ])
    await db.exec(readFileSync("supabase/migrations/" + file + ".sql", "utf8"));
  const accounts = ["recipient", "full", "partial", "private", "late"].map(
    (name) => ({
      id: crypto.randomUUID(),
      email: name + "@example.com",
      email_confirmed_at: new Date().toISOString(),
      aud: "authenticated",
      app_metadata: {},
      user_metadata: {},
    }),
  );
  const [user, full, partial, limited, late] = accounts;
  const positions = {
    7: { x: -508.25, y: -94.5 },
    recipient: { x: 106, y: 266 },
    r: { x: 397, y: -405 },
  };
  const login = (a) => db.exec(`set role authenticated; set app.uid='${a.id}'`);
  for (const account of accounts) {
    await db.exec("reset role");
    await db.query("insert into auth.users values ($1,$2,now())", [
      account.id,
      account.email,
    ]);
    if (account === user) continue;
    await login(account);
    const member = (id, name, role, parents = []) => ({
      id,
      name,
      role,
      parents,
      entries: [],
    });
    const name = account.email.split("@")[0];
    await db.query("insert into health_trees(body) values($1)", [
      JSON.stringify({
        members: [
          member("7", name + " sender", "You"),
          member("recipient", "Alias", "Child", ["7"]),
          member("r", name + " relative", "Sister"),
        ],
        tasks: [],
        positions: account === full ? positions : undefined,
      }),
    ]);
  }
  async function invite(account, role = "Viewer", all = true) {
    await login(account);
    const result = await db.query(
      "select * from kin_access('invite','recipient',$1,null,$2,$3,array['r'],false)",
      [user.email.toUpperCase(), role, all],
    );
    await login(user);
    return result.rows[0].id;
  }
  const fullId = await invite(full);
  await invite(partial, "Viewer", false);
  await invite(limited, "Private", false);
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const requests = [];
  let failAcceptance = false,
    loseResponse = false;
  const ownTree = async () =>
    (await db.query("select body,version from health_trees")).rows;
  await page.route("https://kinwell.invalid/**", async (route) => {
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
      if (request.method() === "GET") return send(await ownTree());
      const { body, version } = request.postDataJSON();
      return send(
        (
          await db.query(
            version === 1
              ? "insert into health_trees(body,version) values ($1,$2) returning version"
              : "update health_trees set body=$1,version=$2 where version=$2-1 returning version",
            [JSON.stringify(body), version],
          )
        ).rows,
      );
    }
    if (path === "/rest/v1/rpc/kin_access") {
      const {
        op,
        person,
        address,
        link,
        privilege_name,
        entire,
        chosen,
        records,
      } = request.postDataJSON();
      if (op === "accept" && failAcceptance) {
        failAcceptance = false;
        return route.fulfill({ status: 409, json: { message: "retry" } });
      }
      const result = await db.query(
        "select * from kin_access($1,$2,$3,$4,$5,$6,$7,$8)",
        [op, person, address, link, privilege_name, entire, chosen, records],
      );
      if (op === "accept" && loseResponse) {
        loseResponse = false;
        return route.fulfill({
          status: 503,
          json: { message: "lost response" },
        });
      }
      return send(result.rows);
    }
    if (path === "/rest/v1/rpc/kin_shared") {
      const { link } = request.postDataJSON();
      requests.push(link);
      return send(
        (await db.query("select kin_shared($1) as tree", [link])).rows[0].tree,
      );
    }
    return route.abort();
  });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const card = (name) => page.locator(".card").filter({ hasText: name });
  await page.goto("http://localhost:5188/");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill("fictional-pass");
  await click("Sign in");
  await page.getByText("Family invitations", { exact: true }).waitFor();
  assert.equal(await page.getByRole("checkbox").count(), 3);
  assert.equal((await ownTree()).length, 0);
  await page.getByLabel("Your display name").fill("New account");
  await page.getByLabel("Date of birth").fill("1990-05-02");
  for (const name of ["full", "partial"])
    await page.getByRole("checkbox", { name: new RegExp(name + "@") }).check();
  assert.equal(requests.length, 0);
  await click("Start my tree and accept");
  await card("partial relative").waitFor();
  await card("full sender").waitFor();
  await card("full relative").waitFor();
  assert.equal(await page.locator(".card").count(), 5);
  assert.equal(await card(/private|Alias|partial sender/).count(), 0);
  assert.equal(requests.length, 2);
  const layout = page.getByLabel("Tree layout");
  const point = (name) =>
    card(name).evaluate((el) => {
      const matrix = new DOMMatrixReadOnly(
        getComputedStyle(el.closest(".vue-flow__node")).transform,
      );
      return { x: matrix.m41, y: matrix.m42 };
    });
  await layout.waitFor();
  assert.equal(await layout.inputValue(), fullId);
  assert.deepEqual(await point("full sender"), positions["7"]);
  assert.deepEqual(await point("full relative"), positions.r);
  assert.deepEqual(await point("New account"), positions.recipient);
  await layout.selectOption({ label: "My layout" });
  assert.notDeepEqual(await point("New account"), positions.recipient);
  await layout.selectOption(fullId);
  assert.deepEqual(await point("New account"), positions.recipient);
  const stored = (await ownTree())[0].body;
  assert.equal(stored.positions, undefined);
  assert.equal(stored.members.length, 3);
  assert.doesNotMatch(
    JSON.stringify(stored),
    /@|Alias|full sender|partial relative|shared-/,
  );
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await page.getByText("1 family invitation").waitFor();
  // The app is already open when the next invitation arrives.
  await invite(late);
  const refresh = () =>
    page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await refresh();
  await page.getByText("2 family invitations").waitFor();
  await page.getByRole("link", { name: "Review" }).click();
  await page.waitForURL("**/#/family-links");
  await page.getByRole("heading", { name: "Family links" }).waitFor();
  assert.equal(await page.locator("dialog[open]").count(), 0);
  assert.equal(
    await page
      .locator(".links-page")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
    true,
  );
  failAcceptance = true;
  await click("Accept and import");
  await page.getByText(/Could not confirm/).waitFor();
  assert.equal((await ownTree())[0].body.members.length, 3);
  loseResponse = true;
  await click("Accept and import");
  await page
    .locator(".linkbox")
    .filter({ hasText: late.email })
    .getByText("Connected", { exact: true })
    .waitFor();
  await page.getByRole("link", { name: "Family tree" }).click();
  await page.getByText("1 family invitation").waitFor();
  await card("late sender").waitFor();
  await card("late relative").waitFor();
  await page.reload();
  await card("late relative").waitFor();
  assert.equal(await page.locator(".card").count(), 7);
  assert.equal((await ownTree())[0].body.members.length, 4);
  await layout.selectOption(fullId);
  await login(full);
  await db.query(
    "update health_trees set body=jsonb_set(body,'{positions,r,x}','633'),version=version+1",
  );
  await login(user);
  await refresh();
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll(".vue-flow__node")).some(
      (n) =>
        n.textContent.includes("full relative") &&
        new DOMMatrixReadOnly(getComputedStyle(n).transform).m41 === 633,
    ),
  );
  await login(full);
  await db.query("select * from kin_access('permissions','','',$1,'Private')", [
    fullId,
  ]);
  await login(user);
  await refresh();
  await card("full sender").waitFor({ state: "detached" });
  await card("late relative").waitFor();
  assert.equal(await card("full relative").count(), 0);
  assert.equal(
    await layout.locator('option[value="' + fullId + '"]').count(),
    0,
  );
  assert.equal((await ownTree())[0].body.positions, undefined);
  assert.deepEqual(errors, []);
  console.log(
    "Email onboarding, scoped imports, retry, reconnection and revocation passed",
  );
} finally {
  await browser.close();
  await db.close();
}
