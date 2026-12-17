import { computed, ref, watch } from "vue";
import { links, sharedTree, type Connection } from "./connections";
import type { Member } from "./data";
import {
  familyView,
  sharedLayouts,
  projectFamily,
  type ProjectedFamily,
} from "./familyProjection";

// Keep granted profiles out of the owner's saved tree and onward invitations.
export function useImportedFamily(local: () => Member[]) {
  const shared = ref<ProjectedFamily>([]);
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
      // Remove revoked grants immediately. Keep unchanged branches in place
      // during refresh so the canvas doesn't reset its zoom twice.
      shared.value = shared.value.filter(({ source }) =>
        list.some(
          (link) =>
            link.id === source.id &&
            link.state === "Connected" &&
            link.member === source.member &&
            !link.manager &&
            link.access.role === source.access.role &&
            link.access.all === source.access.all,
        ),
      );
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
          rows.push(...projectFamily(source, tree));
        } catch {
          if (!stale) failed.value = true;
        }
      }
      if (!stale) shared.value = rows;
    },
    { immediate: true },
  );
  const members = computed(() => familyView(local(), shared.value));
  const layouts = computed(() =>
    sharedLayouts(shared.value, innerWidth <= 600),
  );
  return { members, opened, failed, layouts };
}
