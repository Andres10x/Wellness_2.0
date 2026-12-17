import { computed, ref, watch } from "vue";
import { links, sharedTree, type Connection } from "./connections";
import type { Member } from "./data";

// Keep granted profiles out of the owner's saved tree and onward invitations.
export function useImportedFamily(local: () => Member[]) {
  const shared = ref<(Member & { source: Connection })[]>([]);
  const failed = ref(false);
  const opened = ref<Connection>();
  watch(
    links,
    async (list, _, cleanup) => {
      let stale = false;
      cleanup(() => {
        stale = true;
      });
      opened.value = undefined;
      shared.value = [];
      failed.value = false;
      const rows: typeof shared.value = [];
      for (const source of list) {
        if (stale) return;
        if (
          source.state !== "Connected" ||
          source.manager ||
          !source.member ||
          source.access.role === "Private" ||
          source.access.role === "Family member"
        )
          continue;
        try {
          const tree = await sharedTree(source.id);
          if (stale) return;
          if (tree.viewerId === undefined) throw Error();
          const mapId = (id: string) =>
            id === "7"
              ? source.member!
              : id === tree.viewerId
                ? "7"
                : "shared-" + source.id + "-" + encodeURIComponent(id);
          for (const m of tree.members) {
            if (m.id === "7" || m.id === tree.viewerId) continue;
            rows.push({
              id: mapId(m.id),
              name: m.name,
              role: "Shared relative",
              entries: [],
              parents: m.parents.map(mapId),
              source,
            });
          }
        } catch {
          if (!stale) failed.value = true;
        }
      }
      if (!stale) shared.value = rows;
    },
    { immediate: true },
  );
  const members = computed(() => {
    const result = [...local()];
    const seen = new Set(result.map((m) => m.id));
    for (const m of shared.value)
      if (!seen.has(m.id)) {
        result.push(m);
        seen.add(m.id);
      }
    return result;
  });
  return { members, opened, failed };
}
