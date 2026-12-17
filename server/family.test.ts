import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { family, bundle, sample } from "../shared/family.ts";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const cyclic = {
  version: 0,
  people: [{ ...sample[0], parents: ["f"] }, ...sample.slice(1)],
};
test("graph and R4 references", () => {
  assert(!family.safeParse(cyclic).success);
  const entries = bundle(sample).entry!;
  assert.equal(entries.length, 12);
  for (const { resource: r } of entries)
    if (r?.resourceType === "RelatedPerson")
      assert(
        entries.some(
          (e) =>
            e.fullUrl ===
              (r as import("fhir/r4").RelatedPerson).patient.reference &&
            e.resource?.resourceType === "Patient",
        ),
      );
});
test("MCP stdio checks cycles", async (t) => {
  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["server/mcp.ts"],
    }),
  );
  t.after(() => client.close());
  const result = await client.callTool({
    name: "check_family",
    arguments: cyclic,
  });
  assert.match(JSON.stringify(result.content), /false/);
});
test("migration isolates two owners with simulated Supabase schemas", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create role anon;create role authenticated;create schema auth;create schema storage;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;
create table storage.buckets(id text,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text);
alter table storage.objects enable row level security;
create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
grant usage on schema auth,storage to authenticated;
grant all on storage.objects to authenticated;`);
  await db.exec(
    readFileSync("supabase/migrations/20261212000000_wellness.sql", "utf8"),
  );
  await db.exec(
    readFileSync(
      "supabase/migrations/20261218000000_procedure_documents.sql",
      "utf8",
    ),
  );
  assert.deepEqual(
    (
      await db.query(
        "select public,file_size_limit from storage.buckets where id='procedure-documents'",
      )
    ).rows,
    [{ public: false, file_size_limit: 5242880 }],
  );
  const a = crypto.randomUUID(),
    b = crypto.randomUUID();
  await db.exec(`insert into auth.users values ('${a}'),('${b}'); set role authenticated; set app.uid='${a}';
insert into wellness_records(kind,body) values ('family','{}');
insert into storage.objects values ('wellness-docs','${a}/file');`);
  for (const uid of [a, b]) {
    await db.exec(`set app.uid='${uid}'`);
    for (const table of ["wellness_records", "storage.objects"])
      assert.equal(
        (await db.query("select * from " + table)).rows.length,
        uid === a ? 1 : 0,
      );
  }
  await assert.rejects(
    db.exec(
      `insert into storage.objects values ('wellness-docs','${a}/file2')`,
    ),
    /row-level/,
  );
  await db.exec(
    `set app.uid='${a}'; insert into storage.objects values ('procedure-documents','${a}/report.pdf'); set app.uid='${b}'`,
  );
  const remove =
    "delete from storage.objects where bucket_id='procedure-documents' returning name";
  assert.equal(
    (
      await db.query(
        "select name from storage.objects where bucket_id='procedure-documents'",
      )
    ).rows.length,
    0,
  );
  assert.equal((await db.query(remove)).rows.length, 0);
  await assert.rejects(
    db.exec(
      `insert into storage.objects values ('procedure-documents','${a}/other.pdf')`,
    ),
    /row-level/,
  );
  await db.exec(`set app.uid='${a}'`);
  assert.equal((await db.query(remove)).rows.length, 1);
});
