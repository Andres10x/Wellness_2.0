import { test } from "node:test";
import assert from "node:assert/strict";
import type { HealthTree, Member } from "../src/health/data.ts";
import { withoutMember } from "../src/health/memberRemoval.ts";

function person(id: string, role: string): Member {
  return { id, role, name: "Example", parents: [], entries: [] };
}
const tree: HealthTree = {
  tasks: ["Review"],
  positions: { mom: { x: 1, y: 2 }, dad: { x: 7, y: 3 } },
  members: [
    {
      ...person("7", "You"),
      parents: ["mom", "dad"],
      momId: "mom",
      dadId: "dad",
      momName: "Example",
      dadName: "Example",
      entries: [{ name: "Pollen", group: "Allergies", detail: "" }],
    },
    person("mom", "Mother"),
    person("dad", "Father"),
    {
      ...person("other", "Sibling"),
      parents: ["mom"],
      momName: "Previous entry",
    },
    { ...person("child", "Son"), parents: ["7"] },
  ],
};
test("deleting one parent clears only their links and position, preserving other profiles", () => {
  const original = structuredClone(tree);
  const next = withoutMember(tree, "mom")!;
  assert.deepEqual(tree, original);
  assert.deepEqual(
    next.members.map((m) => m.id),
    ["7", "dad", "other", "child"],
  );
  assert.deepEqual(next.positions, { dad: { x: 7, y: 3 } });
  assert.deepEqual(next.tasks, tree.tasks);
  const [self, , other, child] = next.members;
  assert.deepEqual(self.parents, ["dad"]);
  assert.equal(self.momId, undefined);
  assert.equal(self.momName, undefined);
  assert.equal(self.dadId, "dad");
  assert.equal(self.dadName, "Example");
  assert.deepEqual(self.entries, tree.members[0].entries);
  assert.deepEqual(other.parents, []);
  assert.equal(other.momName, "Previous entry");
  assert.deepEqual(child.parents, ["7"]);
  const [orphan] = withoutMember(next, "dad")!.members;
  assert.deepEqual(orphan.parents, []);
  assert.equal(orphan.dadId, undefined);
  assert.equal(orphan.dadName, undefined);
});

test("reject self, shared-only, missing and ambiguous targets", () => {
  for (const id of ["7", "shared-example", "", "unknown"])
    assert.equal(withoutMember(tree, id), undefined);
  for (const extra of [person("self", "You"), person("mom", "Other")])
    assert.equal(
      withoutMember({ ...tree, members: [...tree.members, extra] }, extra.id),
      undefined,
    );
});
