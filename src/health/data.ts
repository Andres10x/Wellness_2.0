import { daily } from "./habits";
import { fitnessData } from "./workout";
import { cloud, owner } from "../cloud";
import { demo, demos, links, working } from "./connections";
import { withoutMember } from "./memberRemoval";
import { createAvatar } from "@dicebear/core";
import * as personas from "@dicebear/personas";
import { defineStore } from "pinia";
import { ref, computed } from "vue";
import { attachment, deleteFile, type Attachment } from "./medicalFiles";
import { z } from "zod";
import { groups } from "../../supabase/functions/_shared/recordGuide";
export { groups };
export { catalog } from "../../supabase/functions/_shared/medicalTerms";
const entry = z.object({
  group: z.enum(groups),
  name: z.string().trim().min(1).max(70),
  procedureDate: z.iso.date().optional(),
  documentDate: z.iso.date().optional(),
  document: attachment.optional(),
  detail: z.string().max(240),
});
export type Entry = z.infer<typeof entry>;
const member = z
  .object({
    avatar: z
      .union([
        z.number().int().min(1).max(8),
        z
          .string()
          .max(40000)
          .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/),
      ])
      .optional(),
    id: z.string(),
    name: z.string().trim().min(1).max(45),
    surnameCount: z.union([z.literal(1), z.literal(2)]).optional(),
    causeOfDeath: z.string().trim().min(1).max(120).optional(),
    lifeStatus: z.enum(["Alive", "Deceased"]).optional(),
    // Older records have only a manually entered age.
    age: z.number().int().min(0).max(120).optional(),
    birthDate: z.iso.date().optional(),
    deathDate: z.iso.date().optional(),
    role: z.string().trim().min(1).max(28),
    momId: z.string().optional(),
    dadId: z.string().optional(),
    momName: z.string().trim().max(45).optional(),
    dadName: z.string().trim().max(45).optional(),
    parents: z.array(z.string()).max(2),
    entries: z.array(entry),
  })
  .refine(
    (m) =>
      !m.deathDate ||
      (m.lifeStatus === "Deceased" &&
        (!m.birthDate || m.birthDate <= m.deathDate)),
  );
export type Member = z.infer<typeof member>;
function make(
  id: string,
  name: string,
  role: string,
  age: number,
  parents: string[],
  ...conditions: string[]
): Member {
  return {
    id,
    name,
    age,
    role,
    parents,
    entries: conditions.map((name) => ({
      name,
      group: "Conditions",
      detail: "Reported in family history",
    })),
  };
}
const seed = [
  make(
    "1",
    "James Miller",
    "Grandfather",
    81,
    [],
    "Hypertension",
    "Type 2 diabetes",
  ),
  make("2", "Rose Miller", "Grandmother", 79, [], "Osteoarthritis"),
  make("3", "Henry Clark", "Grandfather", 83, [], "High cholesterol"),
  make("4", "Alice Clark", "Grandmother", 78, [], "Asthma", "Migraine"),
  make("5", "David Miller", "Father", 55, ["1", "2"], "Hypertension"),
  make("6", "Laura Miller", "Mother", 53, ["3", "4"], "Migraine", "Asthma"),
  make("7", "Emma Miller", "You", 29, ["5", "6"], "Asthma", "Migraine"),
  make("8", "Ethan Miller", "Brother", 25, ["5", "6"]),
];
seed[6].entries.push(
  {
    group: "Medications",
    name: "Albuterol inhaler",
    detail: "Recorded in 2024",
  },
  { group: "Allergies", name: "Pollen", detail: "Seasonal" },
  { group: "Immunizations", name: "Influenza", detail: "October 2025" },
);
const hair = [
  "balding",
  "straightBun",
  "shortCombover",
  "bobCut",
  "shortCombover",
  "curly",
  "long",
  "curlyHighTop",
] as const;
const colors = [
  "dceaff",
  "fbe4d9",
  "def1f2",
  "ece5ff",
  "daebff",
  "fee7d6",
  "cbf4ec",
  "e9e6ff",
];
const cache = new Map<string, string>();
export function portrait(id: string, avatar?: Member["avatar"]) {
  if (typeof avatar === "string") return avatar;
  if (avatar) {
    const key = "preset-" + avatar;
    if (!cache.has(key))
      cache.set(
        key,
        createAvatar(personas, {
          seed: key,
          hair: [hair[avatar - 1]],
          skinColor: [["f5d0ad", "b97850", "eab48b", "77472f"][avatar % 4]],
          backgroundColor: [colors[avatar - 1]],
          clothingColor: ["31887c", "517da7", "785da9"],
          facialHairProbability: 0,
        }).toDataUri(),
      );
    return cache.get(key)!;
  }
  if (!cloud && demo === demos[1])
    id = id === "7" ? "8" : id === "8" ? "7" : id;
  if (!cloud && demo === demos[2])
    id = id === "7" ? "6" : id === "5" ? "7" : id;
  const i = Number(id) - 1;
  if (!cache.has(id))
    cache.set(
      id,
      createAvatar(personas, {
        seed: id,
        hair: hair[i] ? [hair[i]] : undefined,
        hairColor: [i < 4 ? "a8a5a3" : i === 5 ? "955234" : "503934"],
        eyes: [i === 0 || i === 3 || i === 4 ? "glasses" : "open"],
        skinColor: ["efbd95"],
        clothingColor: [i % 2 ? "517da7" : "31887c"],
        mouth: ["smile"],
        facialHairProbability: 0,
        backgroundColor: [colors[i] || "deebff"],
      }).toDataUri(),
    );
  return cache.get(id)!;
}
export const eatingStyles = ["Mixed", "Vegetarian", "Plant-based"] as const;
const mealSettings = z.object({
  style: z.enum(eatingStyles),
  avoid: z.array(z.string().max(50)).max(100),
  swaps: z
    .array(
      z.object({
        date: z.iso.date(),
        slot: z.enum(["Breakfast", "Lunch", "Dinner"]),
        recipe: z.string().max(80),
      }),
    )
    .max(84),
});
export type MealSettings = z.infer<typeof mealSettings>;
const schema = z.object({
  fitness: fitnessData.optional(),
  mealSettings: mealSettings.optional(),
  habits: z.array(daily).max(366).optional(),
  members: z.array(member).min(1),
  tasks: z.array(z.string()),
  positions: z
    .record(z.string(), z.object({ x: z.number(), y: z.number() }))
    .optional(),
});
export type HealthTree = z.infer<typeof schema>;
const key = "kinwell.demo.v1" + (demo === demos[0] ? "" : "." + demo);
function demoSeed() {
  if (demo === demos[1])
    return [
      make("6", "Laura Miller", "Mother", 53, []),
      make("7", "Ethan Miller", "You", 25, ["6"]),
      make("8", "Emma Miller", "Sister", 29, ["6"]),
    ];
  if (demo === demos[2])
    return [
      make("7", "Laura Miller", "You", 53, []),
      make("5", "Emma Miller", "Daughter", 29, ["7"]),
      make("8", "Ethan Miller", "Son", 25, ["7"]),
    ];
  return structuredClone(seed);
}
export const useHealth = defineStore("health", () => {
  const error = ref("");
  let version = 0;
  const saving = ref(false);
  async function load() {
    if (!cloud) return false;
    const { data: row } = await cloud
      .from("health_trees")
      .select("body,version")
      .eq("owner", owner.value)
      .maybeSingle()
      .throwOnError();
    if (!row) return false;
    data.value = schema.parse(row.body);
    version = row.version;
    return true;
  }
  function read(): HealthTree {
    if (cloud) return { members: [] as Member[], tasks: [] as string[] };

    try {
      const raw = localStorage.getItem(key);
      if (raw) return schema.parse(JSON.parse(raw));
    } catch {
      error.value = "Local data unavailable. Showing sample records.";
    }
    return { members: demoSeed(), tasks: [] as string[] };
  }
  const data = ref(read()),
    selected = ref("7"),
    expanded = ref("Conditions"),
    panel = ref(false);
  const current = computed(() =>
    data.value.members.find((p) => p.id === selected.value)!,
  );
  const pending = ref(false);
  const saved = ref(false);
  let active: Promise<boolean> | undefined;
  let deletion: HealthTree | undefined;
  const retired = new Map<string, Attachment>();
  function documents(members: Member[]) {
    return members.flatMap((m) =>
      m.entries.flatMap((e) => (e.document ? [e.document] : [])),
    );
  }
  function publish(next: HealthTree) {
    // Only remove replaced files after the new snapshot is durable.
    for (const doc of documents(data.value.members)) retired.set(doc.id, doc);
    for (const doc of documents(next.members)) retired.delete(doc.id);
    data.value = next;
  }
  function save(next: HealthTree) {
    if (deletion) return Promise.resolve(false);
    const result = schema.safeParse(next);
    if (!result.success) {
      error.value = "Check the required fields before saving.";
      return Promise.resolve(false);
    }
    publish(result.data);
    pending.value = true;
    return flush();
  }
  function deleteMember(id: string) {
    if (
      pending.value ||
      active ||
      working.value ||
      selected.value !== id ||
      links.value.some((link) => link.member === id)
    )
      return Promise.resolve(false);
    const next = withoutMember(data.value, id);
    if (!next) return Promise.resolve(false);
    // Unlike autosaved edits, keep the profile visible until storage confirms.
    deletion = next;
    pending.value = true;
    return flush();
  }
  function flush(): Promise<boolean> {
    if (active) return active;
    if (!pending.value) return Promise.resolve(true);
    saving.value = true;
    error.value = "";
    active = Promise.resolve().then(drain);
    return active;
  }
  async function drain() {
    try {
      // Each edit replaces the snapshot. Coalesce changes during a write.
      while (pending.value) {
        let clean = deletion ?? data.value;
        if (cloud) {
          const table = cloud.from("health_trees");
          const payload = { body: clean, version: version + 1 };
          const query = version
            ? table
                .update(payload)
                .eq("owner", owner.value)
                .eq("version", version)
            : table.insert({ ...payload, owner: owner.value });
          const { data: row } = await query
            .select("version")
            .maybeSingle()
            .throwOnError();
          if (!row) {
            error.value = "Saved elsewhere. Refresh before editing.";
            return false;
          }
          version = row.version;
        } else localStorage.setItem(key, JSON.stringify(clean));
        if (deletion) {
          publish(deletion);
          deletion = undefined;
          clean = data.value;
          selected.value = "7";
          expanded.value = "Conditions";
          panel.value = false;
        }
        if (clean === data.value && retired.size) {
          const obsolete = [...retired.values()];
          retired.clear();
          const results = await Promise.allSettled(obsolete.map(deleteFile));
          if (results.some((result) => result.status === "rejected"))
            error.value =
              "Changes saved, but a removed document may remain in storage.";
        }
        pending.value = clean !== data.value;
      }
      saved.value = true;
      return true;
    } catch {
      error.value = "Changes not saved. Check your connection or storage.";
      return false;
    } finally {
      // Never replay a failed deletion on reconnect or a later autosave.
      if (deletion) {
        deletion = undefined;
        pending.value = false;
      }
      active = undefined;
      saving.value = false;
    }
  }
  function update(p: Member) {
    const members = data.value.members;
    return save({
      ...data.value,
      members: members.some((m) => m.id === p.id)
        ? members.map((m) => (m.id === p.id ? p : m))
        : [...members, p],
    });
  }
  function show(id: string, group = "Conditions") {
    expanded.value = group;
    selected.value = id;
    panel.value = true;
  }
  return {
    data,
    expanded,
    current,
    selected,
    panel,
    show,
    update,
    deleteMember,
    save,
    load,
    saving,
    pending,
    saved,
    flush,
    error,
  };
});
