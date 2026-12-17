import assert from "node:assert/strict";
import { test } from "node:test";
import { treeLayout } from "../src/health/generations.ts";
import {
  familyView,
  projectFamily,
  sharedLayouts,
} from "../src/health/familyProjection.ts";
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

test("all 30 cards follow the sender, including both mapped profiles, without copying positions", () => {
  const members = Array.from({ length: 30 }, (_, i) => ({
    id: i === 0 ? "7" : i === 1 ? "mom" : "person" + i,
    name: "Person " + i,
    role: i === 0 ? "You" : i === 1 ? "Mother" : "Cousin",
    parents: i === 0 ? ["mom"] : [],
    position: {
      x: -720.75 + (i % 8) * 260,
      y: 881.5 - Math.floor(i / 8) * 325,
    },
  }));
  const rows = projectFamily(source, { viewerId: "mom", members });
  const [layout] = sharedLayouts(rows, false);
  assert.equal(layout.positions.size, 30);
  assert.equal(layout.graph?.self.id, "parent");
  for (const [index, m] of members.entries()) {
    const id = index === 0 ? "parent" : index === 1 ? "7" : "shared-a-" + m.id;
    assert.deepEqual(layout.positions.get(id), m.position);
  }
  const view = familyView(local, rows);
  const result = treeLayout(view, layout.positions, false);
  assert.equal(result.self.name, "Me");
  assert.deepEqual(result.positions.get("7"), members[1].position);
  assert.deepEqual(result.positions.get("parent"), members[0].position);
  assert.equal(result.positions.size, 31);
  assert.doesNotMatch(JSON.stringify(view), /position/);
  assert.deepEqual(sharedLayouts([], false), []);
});
test("missing or invalid coordinates use the sender's automatic layout and limited grants stay separate", () => {
  const members = [
    { id: "7", role: "You", name: "Child", parents: ["mom"] },
    {
      id: "mom",
      role: "Mother",
      name: "Parent",
      parents: [],
      position: { x: "bad", y: 2 },
    },
    { id: "a", role: "Aunt", name: "Relative", parents: [], position: null },
  ];
  const rows = projectFamily(source, { viewerId: "mom", members });
  for (const mobile of [true, false]) {
    const expected = treeLayout(members, new Map(), mobile);
    const [layout] = sharedLayouts(rows, mobile);
    assert.deepEqual(layout.positions.get("7"), expected.positions.get("mom"));
    assert.deepEqual(
      layout.positions.get("parent"),
      expected.positions.get("7"),
    );
    assert.deepEqual(
      layout.positions.get("shared-a-a"),
      expected.positions.get("a"),
    );
  }
  const scoped = {
    ...source,
    id: "other",
    member: "dad",
    access: { ...source.access, all: false },
  };
  const partial = projectFamily(scoped, {
    viewerId: null,
    members: [
      { ...members[2], position: { x: 31, y: 21 } },
      { ...members[1], position: { x: 200, y: 210 } },
    ],
  });
  const layouts = sharedLayouts([...rows, ...partial], false);
  assert.equal(layouts.length, 2);
  assert.equal(layouts[1].positions.size, 2);
  assert.equal(layouts[1].positions.has("7"), false);
  assert.deepEqual(layouts[1].positions.get("shared-other-a"), {
    x: 31,
    y: 21,
  });
});
