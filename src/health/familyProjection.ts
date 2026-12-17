import { z } from "zod";
import type { Connection } from "./connections";
import type { Member } from "./data";

// Only retain the fields needed on the canvas, even for medical grants.
const projection = z.object({
  viewerId: z.string().nullable(),
  members: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().trim().min(1).max(45),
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
  return members.map(({ id, name, parents }) => ({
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
