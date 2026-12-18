import type { HealthTree } from "./data";

// Only owned profiles can be removed. Shared cards never enter this snapshot.
export function withoutMember(
  tree: HealthTree,
  id: string,
): HealthTree | undefined {
  const matches = tree.members.filter((m) => m.id === id);
  if (
    !id ||
    id === "7" ||
    matches.length !== 1 ||
    matches[0].role === "You" ||
    !tree.members.some((m) => m.id === "7")
  )
    return;

  const members = tree.members
    .filter((m) => m.id !== id)
    .map((m) => {
      const child = { ...m, parents: m.parents.filter((p) => p !== id) };
      if (child.momId === id) {
        delete child.momId;
        delete child.momName;
      }
      if (child.dadId === id) {
        delete child.dadId;
        delete child.dadName;
      }
      return child;
    });
  const next = { ...tree, members };
  if (tree.positions) {
    next.positions = { ...tree.positions };
    delete next.positions[id];
  }
  return next;
}
