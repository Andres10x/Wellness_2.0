import { ref } from "vue";
import { cloud, owner } from "../cloud";
export const demos = [
  "emma@example.com",
  "ethan@example.com",
  "laura@example.com",
];
const selected = sessionStorage.getItem("demo-person") ?? "";
export const demo = demos.includes(selected) ? selected : demos[0];
export const email = ref(cloud ? "" : demo);
export function switchDemo(next: string) {
  if (!cloud && demos.includes(next)) {
    sessionStorage.setItem("demo-person", next);
    location.reload();
  }
}
export const roles = [
  "Private",
  "Family member",
  "Viewer",
  "Editor",
  "Administrator",
] as const;
export type Access = {
  role: (typeof roles)[number];
  all: boolean;
  ids: string[];
  medical: boolean;
};
export const privateAccess = (): Access => ({
  role: "Private",
  all: false,
  ids: [],
  medical: false,
});
export type Connection = {
  manager: boolean;
  access: Access;
  id: string;
  email: string;
  member: string | null;
  state: "Connected" | "Pending" | "Incoming";
};
type Action = "permissions" | "list" | "invite" | "accept" | "remove";
export const links = ref<Connection[]>([]);
export const notice = ref("");
export const working = ref(false);
export const accessReady = ref(!cloud);
type Pair = {
  access?: Access;
  id: string;
  from: string;
  to: string;
  member: string;
  other?: string;
  expires: number;
};
function simulate(
  op: Action,
  person: string,
  address: string,
  link?: string,
  access: Access = privateAccess(),
): Connection[] {
  const key = "kinwell.demo.links.v1";
  let pairs: Pair[] = JSON.parse(localStorage.getItem(key) ?? "[]");
  pairs = pairs.filter((p) => p.other || p.expires > Date.now());
  const pair = pairs.find((p) => p.id === link);
  if (op === "permissions") {
    if (!pair || pair.from !== demo) throw Error();
    pair.access = access;
  }
  if (op === "invite") {
    if (
      !demos.includes(address) ||
      address === demo ||
      pairs.some(
        (p) =>
          (p.from === demo && (p.to === address || p.member === person)) ||
          (p.to === demo && (p.from === address || p.other === person)),
      )
    )
      throw Error();
    pairs.push({
      id: crypto.randomUUID(),
      from: demo,
      access,
      to: address,
      member: person,
      expires: Date.now() + 604800000,
    });
  }
  if (op === "accept") {
    if (
      !pair ||
      pair.other ||
      pair.to !== demo ||
      !person ||
      person === "7" ||
      pairs.some(
        (p) =>
          (p.from === demo && p.member === person) ||
          (p.to === demo && p.other === person),
      )
    )
      throw Error();
    pair.other = person;
  }
  if (op === "remove")
    pairs = pairs.filter(
      (p) => p.id !== link || (p.from !== demo && p.to !== demo),
    );
  if (op !== "list") localStorage.setItem(key, JSON.stringify(pairs));
  return pairs
    .filter((p) => p.from === demo || p.to === demo)
    .map((p) => ({
      id: p.id,
      manager: p.from === demo,
      access: p.access ?? privateAccess(),
      email: p.from === demo ? p.to : p.from,
      member: p.from === demo ? p.member : (p.other ?? null),
      state: p.other ? "Connected" : p.from === demo ? "Pending" : "Incoming",
    }));
}
export async function sync(
  action: Action | "check" = "list",
  person = "",
  address = "",
  link?: string,
  access: Access = privateAccess(),
) {
  if (working.value) return false;
  const op = action === "check" ? "list" : action;
  working.value = true;
  notice.value = "";
  try {
    let next: Connection[];
    if (cloud) {
      if (!owner.value) throw Error();
      const { data, error } = await cloud.rpc("kin_access", {
        op,
        person,
        address,
        link: link ?? null,
        privilege_name: access.role,
        entire: access.all,
        chosen: access.ids,
        records: access.medical,
      });
      if (
        error?.code === "PGRST202" &&
        op !== "permissions" &&
        access.role === "Private"
      ) {
        // Keep basic links usable before the migration. Never downgrade a grant.
        accessReady.value = false;
        const legacy = await cloud
          .rpc("kin_connections", { op, person, address, link: link ?? null })
          .throwOnError();
        next = legacy.data.map((item: Connection) => ({
          ...item,
          manager: false,
          access: privateAccess(),
        }));
      } else {
        if (error) throw error;
        accessReady.value = true;
        next = data;
      }
    } else next = simulate(op, person, address, link, access);
    // A periodic inbox check shouldn't re-download all granted health records.
    // Foreground refresh still revalidates selected IDs hidden from recipients.
    if (
      action !== "check" ||
      JSON.stringify(next) !== JSON.stringify(links.value)
    )
      links.value = next;
    return true;
  } catch {
    if (op === "list") links.value = [];
    notice.value =
      op === "list"
        ? "Unable to load connections. Try refreshing."
        : "Request failed. Refresh and check for a duplicate or expired invitation.";
    return false;
  } finally {
    working.value = false;
  }
}

type SharedEntry = { group: string; name: string; detail: string };
type SharedMember = {
  position?: { x: number; y: number } | null;
  id: string;
  name: string;
  role: string;
  parents: string[];
  entries: SharedEntry[];
};
export type SharedTree = {
  viewerId: string | null;
  members: SharedMember[];
  role: Access["role"];
  medical: boolean;
  version: number;
};
export type Change = {
  target: string;
  expected: number;
  display_name?: string;
  relationship?: string;
  record_index?: number;
  category?: string;
  title?: string;
  notes?: string;
};
export async function sharedTree(
  link: string,
  change?: Change,
): Promise<SharedTree> {
  if (cloud) {
    const { data } = await cloud
      .rpc("kin_shared", { link, ...change })
      .throwOnError();
    return data;
  }
  // Simulate the same grant using the fictional account's local snapshot.
  const pairs: Pair[] = JSON.parse(
    localStorage.getItem("kinwell.demo.links.v1") ?? "[]",
  );
  const pair = pairs.find((p) => p.id === link && p.to === demo && p.other);
  if (
    !pair?.access ||
    pair.access.role === "Private" ||
    !demos.includes(pair.from)
  )
    throw Error();
  const { role, all, ids, medical } = pair.access;
  const key =
    "kinwell.demo.v1" + (pair.from === demos[0] ? "" : "." + pair.from);
  const tree = JSON.parse(localStorage.getItem(key) ?? "null");
  const selected = (id: string) =>
    role === "Family member" ? pair.member === id : all || ids.includes(id);
  const rows: SharedMember[] = tree.members.filter((m: SharedMember) =>
    selected(m.id),
  );
  if (change) {
    const m = rows.find((m) => m.id === change.target);
    if (
      !m ||
      role === "Viewer" ||
      change.expected !== (tree.sharedVersion ?? 0)
    )
      throw Error();
    if (change.record_index !== undefined) {
      const i = change.record_index;
      if (
        !medical ||
        i < 0 ||
        i > m.entries.length ||
        !change.title?.trim() ||
        !change.category
      )
        throw Error();
      m.entries[i] = {
        ...m.entries[i],
        group: change.category,
        name: change.title.trim(),
        detail: change.notes ?? "",
      };
    } else {
      if (!change.display_name?.trim()) throw Error();
      m.name = change.display_name.trim();
      if (change.relationship !== undefined) {
        if (
          role !== "Administrator" ||
          m.id === "7" ||
          !change.relationship.trim() ||
          change.relationship.trim().toLowerCase() === "you"
        )
          throw Error();
        m.role = change.relationship.trim();
      }
    }
    tree.sharedVersion = change.expected + 1;
    localStorage.setItem(key, JSON.stringify(tree));
  }
  return {
    viewerId: selected(pair.member) ? pair.member : null,
    version: tree.sharedVersion ?? 0,
    role,
    medical,
    members: rows.map(({ id, name, role, parents, entries }) => ({
      id,
      name,
      role,
      parents: parents.filter(selected),
      position: tree.positions?.[id]
        ? { x: tree.positions[id].x, y: tree.positions[id].y }
        : null,
      entries: medical
        ? entries.map(({ name, group, detail }) => ({ name, group, detail }))
        : [],
    })),
  };
}
