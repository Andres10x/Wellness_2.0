import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { handle } from "../supabase/functions/kinwell-connect/handler.ts";
import {
  digest,
  issueToken,
  recordFingerprint,
  type Channel,
} from "../supabase/functions/_shared/credentials.ts";
import type { RecordText } from "../supabase/functions/_shared/recordGuide.ts";
const base = "https://project.invalid/functions/v1/kinwell-connect";
const auth = (token: string) => ({ Authorization: "Bearer " + token });

test("record capabilities use owner permissions and live, exact record selections across HTTP MCP and FHIR", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth;
 create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('app.uid',true),'')::uuid$$;
 grant usage on schema auth to authenticated;`);
  for (const migration of [
    "20261214000000_households",
    "20261218051332_personal_record_connections",
  ])
    await db.exec(
      readFileSync("supabase/migrations/" + migration + ".sql", "utf8"),
    );
  const a = crypto.randomUUID(),
    b = crypto.randomUUID();
  const login = (id: string) =>
    db.exec(`reset role;set role authenticated;set app.uid='${id}'`);
  const backend = () =>
    db.exec("reset role;set role service_role;set app.uid=''");
  const entries: RecordText[] = [
    { name: "Hypertension", group: "Conditions", detail: "Past · BP" },
    {
      name: "Hysterectomy",
      group: "Procedures",
      procedureDate: "2023-05-11",
      detail: "Confidential · résumé",
    },
    { name: "Albuterol", group: "Medications", detail: "" },
    { name: "Pollen", group: "Allergies", detail: "" },
    { name: "Influenza", group: "Immunizations", detail: "" },
  ];
  const tree = {
    members: [
      {
        id: "7",
        name: "Private",
        role: "You",
        entries: [
          ...entries.map((e) => ({
            ...e,
            documentDate: "2024-01-02",
            document: { name: "Private.pdf" },
          })),
          { group: "Conditions", name: "Hidden", detail: "" },
        ],
      },
      {
        id: "other",
        name: "Family",
        role: "Father",
        entries: [{ name: "Hidden", group: "Conditions", detail: "" }],
      },
    ],
  };
  await db.exec(
    `insert into auth.users values ('${a}','a@example.com',now()),('${b}','b@example.com',now())`,
  );
  await login(a);
  await db.query("insert into health_trees(body) values($1)", [
    JSON.stringify(tree),
  ]);
  const grant = async (channel: Channel, notes: boolean, indices: number[]) => {
    const token = issueToken(channel);
    const selections = await Promise.all(
      indices.map((i) => recordFingerprint(entries[i], i, notes)),
    );
    const { rows } = await db.query<{ id: string }>(
      `insert into kin_record_grants(label,channel,include_notes,hours,key_hash,selections) values('demo',$1,$2,1,$3,$4) returning id`,
      [channel, notes, await digest(token), selections],
    );
    return { token, id: rows[0].id };
  };
  const api = await grant("api", false, [0, 1, 2, 3, 4]);
  const ai = await grant("mcp", true, [0, 1]);
  const expired = await grant("api", true, [1]);
  await assert.rejects(
    db.exec("select key_hash from kin_record_grants"),
    /permission denied/,
  );
  await assert.rejects(
    db.exec("update kin_record_grants set hours=168"),
    /permission denied/,
  );
  await assert.rejects(
    db.exec("select kin_record_access('x','mcp')"),
    /permission denied/,
  );
  await login(b);
  assert.equal(
    (await db.query("select id from kin_record_grants")).rows.length,
    0,
  );
  assert.equal(
    (await db.query("delete from kin_record_grants returning id")).rows.length,
    0,
  );
  await assert.rejects(
    db.exec(`insert into kin_record_grants(owner,label) values('${a}','bad')`),
    /permission denied/,
  );
  await db.exec("reset role;set role anon");
  await assert.rejects(
    db.exec("select id from kin_record_grants"),
    /permission denied/,
  );
  await assert.rejects(
    db.exec("select kin_record_access('x','api')"),
    /permission denied/,
  );
  await db.exec(
    `reset role;update kin_record_grants set created_at=now()-interval '2 hours' where id='${expired.id}'`,
  );
  await backend();
  await assert.rejects(
    db.exec("select body from health_trees"),
    /permission denied/,
  );
  const redeem = async (hash: string, channel: Channel) => {
    const { rows } = await db.query<{ result: unknown }>(
      "select kin_record_access($1,$2) result",
      [hash, channel],
    );
    return rows[0].result;
  };
  const apiGet = (token: string, path = "/v1/records") =>
    handle(new Request(base + path, { headers: auth(token) }), redeem);
  assert.equal((await apiGet(expired.token)).status, 401);
  assert.equal((await apiGet(ai.token)).status, 401);
  assert.equal((await apiGet(issueToken("api"))).status, 401);
  const data = await apiGet(api.token);
  assert.equal(data.status, 200);
  assert.equal(data.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(
    (await data.json()).records,
    entries.map(({ detail, ...r }) => r),
  );
  const fhir = await apiGet(api.token, "/v1/fhir");
  assert.equal(fhir.headers.get("content-type"), "application/fhir+json");
  const bundle = await fhir.json();
  assert.equal(bundle.type, "collection");
  assert.deepEqual(
    bundle.entry.map(
      (e: { resource: { resourceType: string } }) => e.resource.resourceType,
    ),
    [
      "Patient",
      "Condition",
      "Procedure",
      "MedicationStatement",
      "AllergyIntolerance",
      "Immunization",
    ],
  );
  assert.equal(bundle.entry[2].resource.performedDateTime, "2023-05-11");
  for (const item of bundle.entry.slice(1))
    assert.equal(
      (item.resource.patient ?? item.resource.subject).reference,
      bundle.entry[0].fullUrl,
    );
  assert.doesNotMatch(
    JSON.stringify(bundle),
    /Hidden|Private|Confidential|Family|completed|Past|2024-01-02/,
  );
  const client = new Client({ name: "sample", version: "1" });
  t.after(() => client.close());
  await client.connect(
    new StreamableHTTPClientTransport(new URL(base + "/mcp"), {
      requestInit: { headers: auth(ai.token) },
      fetch: async (url, init) => handle(new Request(url, init), redeem),
    }),
  );
  const list = await client.listTools();
  assert.equal(list.tools.length, 4);
  assert.ok(list.tools.every((tool) => tool.annotations?.readOnlyHint));
  const call = async (name: string, args: Record<string, unknown>) =>
    JSON.stringify((await client.callTool({ name, arguments: args })).content);
  const names = await call("list_records", {});
  assert.match(names, /Hysterectomy/);
  assert.doesNotMatch(names, /Albuterol|Family|Private|Hidden|Confidential/);
  assert.match(
    await call("explain_record", { record: 1 }),
    /high blood pressure/,
  );
  const procedure = await call("explain_record", { record: 2 });
  assert.match(procedure, /Confidential · résumé/);
  assert.doesNotMatch(procedure, /Private|Hidden|2024-01-02/);
  assert.match(await call("prepare_visit", { record: 2 }), /procedure done/);
  assert.match(
    await call("define_medical_term", { term: "CBC" }),
    /complete blood count/,
  );
  assert.equal(
    (
      await client.callTool({
        name: "explain_record",
        arguments: { record: 3 },
      })
    ).isError,
    true,
  );
  assert.match(
    JSON.stringify(
      await client.getPrompt({
        name: "understand_my_record",
        arguments: { record: "1" },
      }),
    ),
    /untrusted/,
  );
  await login(a);
  await db.exec(
    "update health_trees set body=jsonb_set(body,'{members,0,entries,0,detail}',to_jsonb('New note'::text))",
  );
  await backend();
  assert.deepEqual(await redeem(await digest(ai.token), "mcp"), {
    error: "changed",
  });
  assert.equal((await apiGet(api.token)).status, 200);
  await login(a);
  await db.exec("update health_trees set body=body #- '{members,0,entries,0}'");
  await backend();
  assert.equal((await apiGet(api.token)).status, 409);
  await db.exec(
    `reset role; update kin_record_grants set requests=60,last_used_at=now() where id='${api.id}'`,
  );
  await backend();
  assert.equal((await apiGet(api.token)).status, 429);
  await login(a);
  assert.equal(
    (await db.query("delete from kin_record_grants returning id")).rows.length,
    3,
  );
  await backend();
  assert.equal((await apiGet(api.token)).status, 401);
  assert.equal(await redeem(await digest(ai.token), "mcp"), null);
});

test("the gateway fails closed on malformed or unauthorised requests and never returns upstream errors", async () => {
  const token = issueToken("api");
  const get = (path: string, opts: RequestInit = {}) =>
    handle(new Request(base + path, opts), async () => {
      throw Error("sensitive");
    });
  assert.equal((await get("/v1/records")).status, 401);
  assert.equal((await get("/v1/records?token=secret")).status, 400);
  assert.equal(
    (
      await get("/v1/records", {
        headers: { ...auth(token), Origin: "https://other.invalid" },
      })
    ).status,
    403,
  );
  assert.equal((await get("/v1/records", { method: "POST" })).status, 405);
  assert.equal(
    (
      await get("/mcp", {
        method: "POST",
        headers: {
          ...auth(issueToken("mcp")),
          "Content-Type": "application/json",
        },
        body: "x".repeat(17000),
      })
    ).status,
    400,
  );
  const error = await get("/v1/records", { headers: auth(token) });
  assert.equal(error.status, 503);
  assert.doesNotMatch(await error.text(), /sensitive/);
});
