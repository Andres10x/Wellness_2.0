import { cloud, readRecord, writeRecord } from "./cloud";
import { initial } from "../shared/model.ts";
import { defineStore } from "pinia";
import { ref } from "vue";
import { schema, type Workflow } from "../shared/model.ts";
const url = "/api/workflows/default";
export const useWorkflow = defineStore("workflow", () => {
  const flow = ref<Workflow>(),
    status = ref("Loading…"),
    busy = ref(false);
  async function load() {
    try {
      flow.value = schema.parse(
        cloud
          ? await readRecord("workflow", initial)
          : await (await fetch(url)).json(),
      );
      status.value = "";
    } catch {
      status.value = "Load failed. Refresh to retry.";
    }
  }
  async function save() {
    if (!flow.value || busy.value) return;
    const body = schema.safeParse(flow.value);
    if (!body.success) {
      status.value = "Check names and connections";
      return;
    }
    busy.value = true;
    status.value = "Saving…";
    try {
      if (cloud) {
        const version = await writeRecord("workflow", body.data);
        if (!version) {
          status.value = "Changed elsewhere. Reload to sync.";
          return;
        }
        flow.value.version = version;
        if (status.value === "Saving…") status.value = "Saved";
        return;
      }
      const response = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body.data),
      });
      if (response.status === 409) {
        status.value = "Changed elsewhere. Reload to sync.";
        return;
      }
      if (!response.ok) throw Error();
      flow.value.version = schema.parse(await response.json()).version;
      if (status.value === "Saving…") status.value = "Saved";
    } catch {
      status.value = "Save failed. Try again.";
    } finally {
      busy.value = false;
    }
  }
  return { flow, status, busy, load, save };
});
