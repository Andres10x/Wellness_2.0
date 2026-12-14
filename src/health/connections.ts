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
type Connection = {
  id: string;
  email: string;
  member: string | null;
  state: "Connected" | "Pending" | "Incoming";
};
type Action = "list" | "invite" | "accept" | "remove";
export const links = ref<Connection[]>([]);
export const notice = ref("");
export const working = ref(false);
type Pair = {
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
): Connection[] {
  const key = "kinwell.demo.links.v1";
  let pairs: Pair[] = JSON.parse(localStorage.getItem(key) ?? "[]");
  pairs = pairs.filter((p) => p.other || p.expires > Date.now());
  const pair = pairs.find((p) => p.id === link);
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
      email: p.from === demo ? p.to : p.from,
      member: p.from === demo ? p.member : (p.other ?? null),
      state: p.other ? "Connected" : p.from === demo ? "Pending" : "Incoming",
    }));
}
export async function sync(
  op: Action = "list",
  person = "",
  address = "",
  link?: string,
) {
  if (working.value) return false;
  working.value = true;
  notice.value = "";
  try {
    if (cloud) {
      if (!owner.value) throw Error();
      const { data } = await cloud
        .rpc("kin_connections", { op, person, address, link: link ?? null })
        .throwOnError();
      links.value = data;
    } else links.value = simulate(op, person, address, link);
    return true;
  } catch {
    notice.value =
      op === "list"
        ? "Unable to load connections. Try refreshing."
        : "Request failed. Refresh and check for a duplicate or expired invitation.";
    return false;
  } finally {
    working.value = false;
  }
}
