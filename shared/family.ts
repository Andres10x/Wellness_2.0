import { z } from "zod";
import type { Bundle, Patient, RelatedPerson } from "fhir/r4";
const id = z.string().regex(/^[a-zA-Z0-9-]{1,64}$/);
export const person = z.object({
  id,
  name: z.string().trim().min(1).max(64),
  parents: z.array(id).max(2),
});
export type Person = z.infer<typeof person>;
export const family = z
  .object({
    version: z.number().int().nonnegative(),
    people: z.array(person).max(300),
  })
  .refine(({ people }) => {
    const remaining = new Map(people.map((p) => [p.id, p.parents]));
    if (remaining.size !== people.length) return false;
    const done = new Set<string>();
    while (remaining.size) {
      const count = remaining.size;
      for (const [id, parents] of remaining) {
        if (new Set(parents).size !== parents.length) return false;
        if (parents.every((p) => done.has(p))) {
          done.add(id);
          remaining.delete(id);
        }
      }
      if (count === remaining.size) return false;
    }
    return true;
  }, "Invalid or cyclic parent links");
export const sample: Person[] = [
  { id: "a", name: "Elena Rivera", parents: [] },
  { id: "b", name: "Luis Rivera", parents: [] },
  { id: "c", name: "Sofia Rivera", parents: ["a", "b"] },
  { id: "d", name: "Mateo Rivera", parents: ["a", "b"] },
  { id: "e", name: "Noah Brooks", parents: [] },
  { id: "f", name: "Mia Brooks", parents: ["c", "e"] },
];
export function bundle(people: Person[]): Bundle {
  const urls = new Map(
    people.map((p) => [p.id, "urn:uuid:" + crypto.randomUUID()]),
  );
  const entry: NonNullable<Bundle["entry"]> = [];
  for (const p of people) {
    const patient: Patient = {
      resourceType: "Patient",
      id: p.id,
      name: [{ text: p.name }],
    };
    entry.push({ fullUrl: urls.get(p.id), resource: patient });
    for (const parent of p.parents) {
      const relative: RelatedPerson = {
        resourceType: "RelatedPerson",
        patient: { reference: urls.get(p.id) },
        name: [{ text: people.find((a) => a.id === parent)!.name }],
        relationship: [
          {
            coding: [
              {
                system: "http://terminology.hl7.org/CodeSystem/v3-RoleCode",
                code: "PRN",
              },
            ],
          },
        ],
      };
      entry.push({
        fullUrl: "urn:uuid:" + crypto.randomUUID(),
        resource: relative,
      });
    }
  }
  return { resourceType: "Bundle", type: "collection", entry };
}
