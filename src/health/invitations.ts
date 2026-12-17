import { computed, ref } from "vue";
import { links, notice, sync, working, type Access } from "./connections";
import { useHealth, type Member } from "./data";

export const incoming = computed(() =>
  links.value.filter((item) => item.state === "Incoming"),
);

export function invitationScope(access: Access) {
  if (access.role === "Private") return "Email connection only";
  if (access.role === "Family member") return "Your linked profile only";
  return access.all ? "Entire family tree" : "Selected family members";
}

export function linkedRelative(id: string): Member {
  return {
    id,
    name: "Linked relative",
    role: "Other relative",
    parents: [],
    entries: [],
  };
}

export const joining = ref(false);

// The server checks the verified address and expiry and requires an existing
// local member. Never copy the sender's email, link ID or shared data into it.
export async function acceptAndImport(id: string) {
  if (
    joining.value ||
    working.value ||
    !incoming.value.some((l) => l.id === id)
  )
    return false;
  const h = useHealth();
  joining.value = true;
  try {
    if (!(await h.flush())) {
      notice.value = "Save your tree before accepting this invitation.";
      return false;
    }
    const profile = linkedRelative(crypto.randomUUID());
    const write = h.update(profile);
    const placeholder = h.data.members.find((m) => m.id === profile.id);
    const saved = await write;
    if (saved) {
      if (await sync("accept", profile.id, "", id)) return true;
      // A lost response may hide a successful acceptance. Reconcile before
      // discarding the temporary profile. Accepted links can also restore it.
      if (
        (await sync()) &&
        links.value.some(
          (l) =>
            l.id === id && l.state === "Connected" && l.member === profile.id,
        )
      )
        return true;
    }
    // Only undo our own untouched insertion. Every local edit replaces
    // the snapshot, so an intervening edit makes this identity check fail.
    if (placeholder && h.data.members.includes(placeholder)) {
      await h.save({
        ...h.data,
        members: h.data.members.filter((m) => m.id !== profile.id),
      });
    }
    notice.value = saved
      ? "Could not confirm the invitation. Refresh Family links to check its status."
      : "Could not save the linked relative. Check your connection and try again.";
    return false;
  } finally {
    joining.value = false;
  }
}
