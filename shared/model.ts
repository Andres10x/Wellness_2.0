import { z } from "zod";
export const kinds = [
  "Trigger",
  "Message",
  "Delay",
  "Condition",
  "Task",
  "End",
] as const;
export type Kind = (typeof kinds)[number];
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const step = z.object({
  id,
  type: z.literal("step"),
  position: z.object({ x: z.number(), y: z.number() }),
  data: z.object({
    kind: z.enum(kinds),
    title: z.string().trim().min(1).max(60),
    detail: z.string().max(120),
  }),
});
export const schema = z
  .object({
    name: z.string().trim().min(1).max(80),
    version: z.number().int().nonnegative(),
    nodes: z.array(step).max(500),
    edges: z.array(z.object({ id, source: id, target: id })).max(1500),
  })
  .refine(({ nodes, edges }) => {
    const ids = new Set(nodes.map((n) => n.id));
    return (
      ids.size === nodes.length &&
      new Set(edges.map((e) => e.id)).size === edges.length &&
      new Set(edges.map((e) => JSON.stringify([e.source, e.target]))).size ===
        edges.length &&
      edges.every(
        (e) => ids.has(e.source) && ids.has(e.target) && e.source !== e.target,
      )
    );
  });
export type Workflow = z.infer<typeof schema>;
function node(
  id: string,
  x: number,
  y: number,
  kind: Kind,
  title: string,
  detail: string,
): Workflow["nodes"][number] {
  return {
    id,
    type: "step",
    position: { x, y },
    data: { kind, title, detail },
  };
}
export const initial: Workflow = {
  name: "Member onboarding",
  version: 0,
  nodes: [
    node("1", 0, 0, "Trigger", "New member", "When a member signs up"),
    node("2", 0, 148, "Message", "Welcome email", "Send a personal greeting"),
    node("3", 0, 296, "Delay", "Wait 2 days", "Pause for 48 hours"),
    node(
      "4",
      0,
      444,
      "Condition",
      "Profile complete?",
      "Check onboarding status",
    ),
    node(
      "5",
      -182,
      610,
      "Task",
      "Schedule check-in",
      "Assign a wellness coach",
    ),
    node(
      "6",
      182,
      610,
      "Message",
      "Send reminder",
      "Prompt profile completion",
    ),
  ],
  edges: ["12", "23", "34", "45", "46"].map((id) => ({
    id,
    source: id[0],
    target: id[1],
  })),
};
