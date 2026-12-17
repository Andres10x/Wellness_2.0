import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
test("verified email links are mutual, revocable and never grant tree access", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;
 grant usage on schema auth to authenticated;`);
  await db.exec(
    readFileSync("supabase/migrations/20261214000000_households.sql", "utf8"),
  );
  await db.exec(
    readFileSync(
      "supabase/migrations/20261219000000_invitation_email.sql",
      "utf8",
    ),
  );
  const reserve = async (id: string) =>
    (
      await db.query<{ address: string | null }>(
        "select reserve_kin_email($1) as address",
        [id],
      )
    ).rows[0].address;
  const login = async (i: number) =>
    db.exec(
      `set role authenticated;set app.uid='00000000-0000-0000-0000-00000000000${i}'`,
    );
  for (let i = 1; i <= 4; i++) {
    await db.exec(
      `reset role;insert into auth.users values('00000000-0000-0000-0000-00000000000${i}','u${i}@example.com',${i === 4 ? "null" : "now()"});`,
    );
    await login(i);
    await db.exec(
      `insert into health_trees(body) values('{"members":[{"id":"7"},{"id":"relative"}]}')`,
    );
  }
  const call = async (
    op = "list",
    address: string | null = null,
    id: unknown = null,
  ) =>
    (
      await db.query<{ id: string; state: string }>(
        "select * from kin_connections($1,'relative',$2,$3)",
        [op, address, id],
      )
    ).rows;
  await assert.rejects(call(), /Confirmed/);
  await login(1);
  await assert.rejects(call("invite", "u1@example.com"), /Invalid/);
  const [sent] = await call("invite", "U2@EXAMPLE.COM");
  assert.equal(sent.state, "Pending");
  await assert.rejects(
    db.query("select * from kin_mail_attempts"),
    /permission/,
  );
  assert.equal(await reserve(sent.id), "u2@example.com");
  assert.equal(await reserve(sent.id), null);
  await login(3);
  assert.equal(await reserve(sent.id), null);
  assert.deepEqual(await call(), []);
  await assert.rejects(call("accept", null, sent.id), /unavailable/);
  await assert.rejects(db.query("select * from kin_links"), /permission/);
  await login(2);
  assert.equal((await call())[0].state, "Incoming");
  assert.equal((await call("accept", null, sent.id))[0].state, "Connected");
  assert.equal((await db.query("select * from health_trees")).rows.length, 1);
  await login(1);
  assert.equal((await call())[0].state, "Connected");
  assert.equal(await reserve(sent.id), null);
  await call("remove", null, sent.id);
  const [replacement] = await call("invite", "u2@example.com");
  assert.equal(await reserve(replacement.id), null);
  await call("remove", null, replacement.id);
  await login(2);
  assert.deepEqual(await call(), []);
  const [expired] = await call("invite", "u3@example.com");
  await db.exec(
    "reset role;update kin_links set expires=now()-interval '1 hour'",
  );
  await login(2);
  assert.equal(await reserve(expired.id), null);
  await login(3);
  await assert.rejects(call("accept", null, expired.id), /unavailable/);
  assert.deepEqual(await call(), []);
});
