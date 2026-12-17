import { z } from "zod";
import { treeLayout } from "./generations.ts";
import type { Connection } from "./connections";
import type { Member } from "./data";

const coordinate = z.number().min(-1_000_000).max(1_000_000);
// Only retain the fields needed on the canvas, even for medical grants.
const projection = z.object({
  viewerId: z.string().nullable(),
  members: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().trim().min(1).max(45),
      role: z.string().optional(),
      position: z
        .object({ x: coordinate, y: coordinate })
        .optional()
        .catch(undefined),
      parents: z.array(z.string()).max(2),
    }),
  ),
});

export function projectFamily(source: Connection, data: unknown) {
  const sender = source.member;
  if (!sender || sender === "7") throw Error("Missing linked relative");
  const { viewerId, members } = projection.parse(data);
  const visible = new Set(members.map((m) => m.id));
  if (viewerId === "7" || visible.size !== members.length)
    throw Error("Ambiguous shared profiles");

  // Only two identities are known across trees. All other IDs are local
  // to one invitation, including when relatives have identical names.
  const mapId = (id: string) =>
    id === "7"
      ? sender
      : id === viewerId
        ? "7"
        : "shared-" + source.id + "-" + encodeURIComponent(id);
  return members.map(({ id, name, parents, role, position }) => ({
    position,
    role: id === "7" ? "You" : (role ?? "Shared relative"),
    id: mapId(id),
    name,
    parents: parents.filter((p) => p !== id && visible.has(p)).map(mapId),
    source,
  }));
}

export type ProjectedFamily = ReturnType<typeof projectFamily>;

// Overlay the known accounts without modifying the recipient's saved profiles.
export function familyView(local: Member[], shared: ProjectedFamily) {
  const result = new Map<string, Member & { source?: Connection }>(
    local.map((m) => [m.id, m]),
  );
  for (const { id, name, parents, source } of shared) {
    const existing = result.get(id);
    if (id === "7" || id === source.member) {
      if (existing) {
        result.set(id, {
          ...existing,
          name:
            id !== "7" && existing.name === "Linked relative"
              ? name
              : existing.name,
          parents: [...new Set([...existing.parents, ...parents])],
        });
      }
    } else if (!existing) {
      result.set(id, {
        id,
        name,
        parents,
        role: "Shared relative",
        entries: [],
        source,
      });
    }
  }
  return [...result.values()];
}

// A layout belongs to one source tree. Keep the sender's order and roles for
// placement only; the displayed identity and profile data stay recipient-local.
export function sharedLayouts(shared: ProjectedFamily, mobile: boolean) {
  const groups = new Map<string, ProjectedFamily>();
  for (const card of shared) {
    const group = groups.get(card.source.id) ?? [];
    group.push(card);
    groups.set(card.source.id, group);
  }
  const layouts = [];
  for (const [id, cards] of groups) {
    const source = cards[0].source;
    const owner = cards.find((card) => card.id === source.member);
    const saved = new Map(
      cards.flatMap((card) =>
        card.position ? [[card.id, card.position] as const] : [],
      ),
    );
    if (cards.length < 2 || (!source.access.all && saved.size < 2)) continue;
    // Only a complete grant can reproduce the sender's automatic layout.
    const graph =
      source.access.all && owner ? treeLayout(cards, saved, mobile) : undefined;
    layouts.push({
      id,
      name: owner?.name ?? source.email,
      positions: graph?.positions ?? saved,
      graph,
    });
  }
  return layouts.sort(
    (a, b) => b.positions.size - a.positions.size || a.id.localeCompare(b.id),
  );
}
