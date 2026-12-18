// Browser -> mocked Supabase Auth/PostgREST -> actual migrations in a disposable DB.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { PGlite } from "@electric-sql/pglite";
import { digest } from "../supabase/functions/_shared/credentials.ts";

const db = new PGlite();
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const user = {
  id: crypto.randomUUID(),
  email: "sample@example.com",
  email_confirmed_at: new Date().toISOString(),
  aud: "authenticated",
  app_metadata: {},
  user_metadata: {},
};
const names = ["Hypertension", "Biopsy"];
const profile = {
  id: "7",
  role: "You",
  name: "Sample",
  parents: [],
  entries: [
    { group: "Conditions", name: names[0], detail: "Ongoing · BP" },
    {
      group: "Procedures",
      name: names[1],
      detail: "Confidential",
      procedureDate: "2025-01-01",
    },
  ],
};
const family = {
  id: "8",
  role: "Aunt",
  name: "Other",
  parents: [],
  entries: [{ group: "Conditions", name: "Private diagnosis", detail: "" }],
};
const project = "https://kinwell.invalid";
const page = await browser.newPage({ viewport: { width: 390, height: 830 } });
page.setDefaultTimeout(6500);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
try {
  await db.exec(`create role authenticated; create role service_role bypassrls; create role anon; create schema auth;
 create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('app.uid',true),'')::uuid$$;
 grant usage on schema auth to authenticated;`);
  for (const file of [
    "20261214000000_households",
    "20261218051332_personal_record_connections",
  ])
    await db.exec(readFileSync("supabase/migrations/" + file + ".sql", "utf8"));
  const login = () =>
    db.exec(`reset role;set role authenticated;set app.uid='${user.id}'`);
  await db.query("insert into auth.users values ($1,$2,now())", [
    user.id,
    user.email,
  ]);
  await login();
  await db.query("insert into health_trees(body) values($1)", [
    JSON.stringify({ members: [profile, family], tasks: [] }),
  ]);
  const metadata =
    "id,label,channel,include_notes,hours,created_at,record_count,last_used_at";
  await page.route(project + "/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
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
    if (url.pathname === "/rest/v1/rpc/kin_access") return send([]);
    if (url.pathname === "/rest/v1/health_trees")
      return send(
        (await db.query("select body,version from health_trees")).rows,
      );
    if (url.pathname === "/rest/v1/kin_record_grants") {
      if (req.method() === "DELETE") {
        const id = url.searchParams.get("id").slice(3);
        return send(
          (
            await db.query(
              "delete from kin_record_grants where id=$1 returning id",
              [id],
            )
          ).rows[0],
        );
      }
      assert.deepEqual(
        url.searchParams.get("select").split(",").sort(),
        metadata.split(",").sort(),
      );
      if (req.method() === "GET")
        return send(
          (await db.query("select " + metadata + " from kin_record_grants"))
            .rows,
        );
      assert.equal(req.method(), "POST");
      assert.doesNotMatch(
        req.postData(),
        /kw_mcp_|kw_api_|Ongoing|Confidential|Hypertension|Biopsy/,
      );
      const { label, channel, include_notes, hours, key_hash, selections } =
        req.postDataJSON();
      const { rows } = await db.query(
        "insert into kin_record_grants(label,channel,include_notes,hours,key_hash,selections) values($1,$2,$3,$4,$5,$6) returning " +
          metadata,
        [label, channel, include_notes, hours, key_hash, selections],
      );
      return send(rows[0]);
    }
    errors.push(url.pathname);
    return route.abort();
  });
  await page.goto(
    (process.env.TEST_URL ?? "http://localhost:5188/") + "#/records",
  );
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill("fixture-password");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Sign in").click();
  await page.getByRole("link", { name: "Connect apps" }).click();
  await page.getByText("No connections yet.").waitFor();
  const download = async (name) => {
    const pending = page.waitForEvent("download");
    await page.getByRole("link", { name }).click();
    return readFileSync(await (await pending).path(), "utf8");
  };
  const skill = await download("Download medical skill");
  for (const name of [
    "list_records",
    "explain_record",
    "prepare_visit",
    "define_medical_term",
  ])
    assert.ok(skill.includes(name));
  const spec = JSON.parse(await download("Download OpenAPI file"));
  assert.equal(spec.servers[0].url, project + "/functions/v1/kinwell-connect");
  assert.deepEqual(Object.keys(spec.paths), ["/v1/records", "/v1/fhir"]);
  assert.equal(spec.components.securitySchemes.kinwellToken.scheme, "bearer");
  assert.doesNotMatch(
    JSON.stringify(spec),
    /Hypertension|Confidential|kw_api_/,
  );
  for (const channel of ["mcp", "api"]) {
    if (channel === "api")
      await page.setViewportSize({ width: 1280, height: 820 });
    await button("New connection").click();
    await page.getByLabel("Connect to").selectOption(channel);
    await page.getByLabel("Connection name").fill("Fictional client");
    assert.equal(await page.getByLabel("Expires after").inputValue(), "1");
    assert.equal(await page.getByText("Private diagnosis").count(), 0);
    assert.ok(await button("Create token").isDisabled());
    await page.getByLabel(/Hypertension/).check();
    const consent = page.getByLabel(/I authorise/);
    await consent.check();
    const notes = page.getByLabel(/Also share notes/);
    assert.equal(await notes.isChecked(), false);
    if (channel === "mcp") {
      await notes.check();
      assert.equal(await consent.isChecked(), false);
      await consent.check();
    }
    assert.ok(
      await page
        .locator(".integrations")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
    if (process.env.CAPTURE)
      await page.screenshot({ path: "../grant-" + channel + ".png" });
    await button("Create token").click();
    const input = page.getByLabel("Access token", { exact: true });
    await input.waitFor();
    assert.equal(await input.getAttribute("type"), "password");
    assert.ok(
      await page
        .locator(".integrations")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
    const token = await input.inputValue();
    assert.ok(token.startsWith("kw_" + channel + "_"));
    assert.ok(
      await page.evaluate(
        (t) =>
          ![localStorage, sessionStorage].some((s) =>
            JSON.stringify(s).includes(t),
          ),
        token,
      ),
    );
    const hash = await digest(token);
    const redeem = async () => {
      await db.exec("reset role;set role service_role;set app.uid=''");
      const { rows } = await db.query("select kin_record_access($1,$2) data", [
        hash,
        channel,
      ]);
      await login();
      return rows[0].data;
    };
    assert.deepEqual(await redeem(), [
      {
        group: "Conditions",
        name: "Hypertension",
        ...(channel === "mcp" ? { detail: "Ongoing · BP" } : {}),
      },
    ]);
    await button("Done").click();
    await page.reload();
    await button("Revoke").waitFor();
    assert.equal(await input.count(), 0);
    page.once("dialog", (d) => d.accept());
    await button("Revoke").click();
    await page.getByText("No connections yet.").waitFor();
    assert.equal(await redeem(), null);
    console.log(
      channel,
      "owner-only record selection, consent, hashed token, expiry, reload and revocation passed",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await db.close();
}
