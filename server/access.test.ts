import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
test("shared profiles enforce scope, privilege, medical consent, revocation and versioning", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;
 grant usage on schema auth to authenticated;`);
  for (const file of [
    "20261214000000_households",
    "20261220000000_family_access",
    "20261221000000_shared_tree_positions",
  ])
    await db.exec(readFileSync("supabase/migrations/" + file + ".sql", "utf8"));
  const users = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  const login = (i: number) =>
    db.exec(`set role authenticated;set app.uid='${users[i]}'`);
  for (const [i, id] of users.entries()) {
    await db.exec(
      `reset role;insert into auth.users values ('${id}','u${i}@example.com',now())`,
    );
    await login(i);
    await db.exec(
      `insert into health_trees(body) values('{"fitness":{"workouts":[{"activity":"Cycling"}]},"mealSettings":{"style":"Vegetarian","avoid":["tofu"],"swaps":[]},"positions":{"7":{"x":9100,"y":9010},"x":{"x":-34.5,"y":0,"note":"secret"},"unknown":{"x":8200,"y":22}},"members":[{"id":"7","name":"Hidden","role":"You","parents":[],"entries":[]},{"id":"x","role":"Son","name":"Visible","parents":["7"],"entries":[{"name":"Checkup","group":"Procedures","detail":"Notes","document":{"name":"secret"}}]}]}')`,
    );
  }
  await login(0);
  const [{ id }] = (
    await db.query<{ id: string }>(
      `select * from kin_access('invite','x','u1@example.com',null,'Viewer',false,array['x'],false)`,
    )
  ).rows;
  const run = (args = "") =>
    db.query<{ data: { viewerId: string; members: { name: string }[] } }>(
      `select kin_shared('${id}'${args}) data`,
    );
  const access = (role: string, all = true) =>
    db.query(
      `select * from kin_access('permissions','','','${id}','${role}',${all},'{}',true)`,
    );
  await login(1);
  await assert.rejects(run());
  await db.exec(`select * from kin_access('accept','x','','${id}')`);
  assert.equal((await run()).rows[0].data.viewerId, "x");
  assert.deepEqual((await run()).rows[0].data.members, [
    {
      id: "x",
      name: "Visible",
      role: "Son",
      parents: [],
      entries: [],
      position: { x: -34.5, y: 0 },
    },
  ]);
  assert.doesNotMatch(
    JSON.stringify((await run()).rows),
    /secret|9100|9010|8200|unknown|fitness|Cycling|mealSettings|Vegetarian/,
  );
  await assert.rejects(access("Administrator"));
  await assert.rejects(run(",'x',1,'Edit'"));
  await login(2);
  await assert.rejects(run());
  await login(0);
  await assert.rejects(access("Owner"));
  await assert.rejects(access("Editor", false));
  await db.query(
    `select * from kin_access('permissions','','','${id}','Editor',false,array['x'],false)`,
  );
  await login(1);
  await assert.rejects(run(",'x',1,null,null,0,'Procedures','Change','Notes'"));
  await assert.rejects(
    run(",'x',1,'😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀'"),
  );
  await login(0);
  await access("Family member");
  await login(1);
  await assert.rejects(run(",'7',1,'Hidden'"));
  await assert.rejects(run(",'x',1,'Name','Cousin'"));
  const edited = await run(",'x',1,null,null,0,'Procedures','Edited','New'");
  assert.doesNotMatch(JSON.stringify(edited.rows), /secret|Hidden/);
  await assert.rejects(run(",'x',1,'Stale'"));
  await login(0);
  assert.match(
    JSON.stringify((await db.query("select body from health_trees")).rows),
    /secret/,
  );
  await access("Editor");
  await login(1);
  assert.equal((await run(",'7',2,'Updated'")).rows[0].data.members.length, 2);
  await login(0);
  await access("Administrator");
  await login(1);
  await run(",'x',3,'Name','Cousin'");
  const all = (await run()).rows[0].data;
  assert.match(JSON.stringify(all), /9100/);
  assert.doesNotMatch(
    JSON.stringify(all),
    /secret|8200|fitness|Cycling|mealSettings|Vegetarian/,
  );
  assert.equal((await db.query("select * from kin_history")).rows.length, 0);
  await login(0);
  await access("Private");
  assert.ok((await db.query("select * from kin_history")).rows.length >= 4);
  await login(1);
  await assert.rejects(run());
  await login(0);
  await access("Viewer");
  await db.query(`select * from kin_access('remove','','','${id}')`);
  await login(1);
  await assert.rejects(run());
});
