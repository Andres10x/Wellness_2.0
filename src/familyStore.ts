import { defineStore } from "pinia";
import { family, sample, type Person } from "../shared/family";
import { cloud, readRecord, writeRecord, owner } from "./cloud";
export const useFamily = defineStore("family", {
  state: () => ({
    people: [] as Person[],
    version: 0,
    loaded: false,
    busy: false,
    message: "",
  }),
  actions: {
    async load() {
      try {
        const record = cloud
          ? await readRecord("family", { version: 0, people: [] })
          : (JSON.parse(localStorage.getItem("wellness-demo") ?? "null") ?? {
              version: 0,
              people: sample,
            });
        Object.assign(this, family.parse(record), { loaded: true });
      } catch {
        this.message = "Could not load tree. Reload to retry.";
      }
    },
    async update(people: Person[]) {
      if (!this.loaded || this.busy) return false;
      const result = family.safeParse({ people, version: this.version });
      if (!result.success) {
        this.message = "Check names and parent links. Cycles are not allowed.";
        return false;
      }
      this.busy = true;
      try {
        const version = cloud
          ? await writeRecord("family", result.data)
          : this.version + 1;
        if (!version) {
          this.message = "Tree changed elsewhere. Reload before editing.";
          return false;
        }
        if (!cloud)
          localStorage.setItem(
            "wellness-demo",
            JSON.stringify({ ...result.data, version }),
          );
        this.people = result.data.people;
        this.version = version;
        this.message = "Saved";
        return true;
      } catch {
        this.message = "Save failed. Try again.";
        return false;
      } finally {
        this.busy = false;
      }
    },
  },
});
