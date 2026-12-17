import assert from "node:assert/strict";
import { test } from "node:test";
import { familyView, projectFamily } from "../src/health/familyProjection.ts";
import type { Connection } from "../src/health/connections.ts";
import type { Member } from "../src/health/data.ts";

const source: Connection = {
  id: "a",
  member: "parent",
  manager: false,
  email: "sender@example.com",
  state: "Connected",
  access: { role: "Viewer", all: true, ids: [], medical: true },
};
const local: Member[] = [
  { id: "7", name: "Me", role: "You", parents: ["dad"], entries: [] },
  { id: "dad", name: "Dad", role: "Father", parents: [], entries: [] },
  {
    id: "parent",
    name: "Linked relative",
    role: "Other relative",
    parents: [],
    entries: [],
  },
];
const incoming = {
  viewerId: "child",
  members: [
    { id: "7", name: "Jane", parents: ["dad"] },
    { id: "child", name: "My other name", parents: ["7"] },
    {
      id: "dad",
      name: "Pat",
      role: "Father",
      parents: [],
      entries: [{ name: "Private medical detail" }],
    },
  ],
};

test("shared parent edges and sender names appear only in the tree projection", () => {
  const snapshot = structuredClone(local);
  const shared = projectFamily(source, incoming);
  const view = familyView(local, [...shared, ...shared]);
  assert.equal(view.length, 4);
  assert.equal(view[0].name, "Me");
  assert.deepEqual(view[0].parents, ["dad", "parent"]);
  assert.equal(view[2].name, "Jane");
  assert.deepEqual(view[2].parents, [view[3].id]);
  assert.equal(view[3].role, "Shared relative");
  assert.equal(view[3].source, source);
  assert.deepEqual(view[3].entries, []);
  assert.doesNotMatch(JSON.stringify(shared), /Private medical detail/);
  assert.deepEqual(local, snapshot);
  assert.deepEqual(familyView(local, []), snapshot);
});

test("manual names and scoped IDs survive overlapping and partial invitations", () => {
  const other = { ...source, id: "b", member: "dad" };
  const limited = {
    viewerId: null,
    members: [{ id: "dad", name: "Pat", parents: ["7"] }],
  };
  const view = familyView(local, [
    ...projectFamily(source, limited),
    ...projectFamily(other, incoming),
  ]);
  assert.equal(view.length, 5);
  assert.equal(view[1].name, "Dad");
  assert.equal(view[2].name, "Linked relative");
  assert.deepEqual(view[3].parents, []);
  assert.notEqual(view[3].id, view[4].id);
  assert.equal(view[3].name, view[4].name);
  assert.deepEqual(view[0].parents, ["dad"]);
});
