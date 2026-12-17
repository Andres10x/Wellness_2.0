<script setup lang="ts">
import { onMounted, ref } from "vue";
import {
  sharedTree,
  type Change,
  type Connection,
  type SharedTree,
} from "./connections";
import { groups } from "./data";
const props = defineProps<{ link: Connection }>();
const emit = defineEmits(["close"]);
const dialog = ref<HTMLDialogElement>(),
  tree = ref<SharedTree>(),
  busy = ref(false),
  message = ref("");
onMounted(() => {
  dialog.value?.showModal();
  void load();
});
async function load(change?: Change) {
  if (busy.value) return;
  busy.value = true;
  message.value = "";
  try {
    tree.value = await sharedTree(props.link.id, change);
    if (change) message.value = "Changes saved.";
  } catch {
    tree.value = undefined;
    message.value =
      "Access or data may have changed. Refresh to check your permissions.";
  } finally {
    busy.value = false;
  }
}
function save(event: Event, id: string, index?: number) {
  if (!tree.value) return;
  const fields = new FormData(event.target as HTMLFormElement);
  const field = (key: string) => String(fields.get(key) ?? "").trim();
  const base = { target: id, expected: tree.value.version };
  if (index === undefined)
    void load({
      ...base,
      display_name: field("name"),
      relationship: fields.has("role") ? field("role") : undefined,
    });
  else
    void load({
      ...base,
      record_index: index,
      category: field("group"),
      title: field("title"),
      notes: field("notes"),
    });
}
</script>
<template>
  <dialog
    ref="dialog"
    aria-label="Shared profiles"
    @cancel.prevent="emit('close')"
  >
    <div class="flex justify-between items-center">
      <h2>Shared profiles</h2>
      <button @click="emit('close')">Close</button>
    </div>
    <p class="wrap-anywhere">{{ link.email }} · {{ tree?.role }}</p>
    <button class="secondary my-3" :disabled="busy" @click="load()">
      Refresh profiles
    </button>
    <p role="status">{{ busy ? "Loading…" : message }}</p>
    <template v-if="tree">
      <p>
        Relationships are relative to the tree owner. Changes here affect their
        tree.
      </p>
      <p v-if="!tree.members.length">No profiles available.</p>
      <details v-for="m in tree.members" :key="m.id">
        <summary class="wrap-anywhere">{{ m.name }} · {{ m.role }}</summary>
        <p
          v-for="parent in tree.members.filter((p) => m.parents.includes(p.id))"
          :key="parent.id"
        >
          Parent · {{ parent.name }}
        </p>
        <form
          v-if="tree.role !== 'Viewer'"
          :key="tree.version"
          @submit.prevent="save($event, m.id)"
        >
          <label
            >Full name<input
              name="name"
              required
              maxlength="45"
              pattern=".*\S.*"
              :value="m.name"
          /></label>
          <label v-if="tree.role === 'Administrator' && m.id !== '7'"
            >Relationship to owner<input
              name="role"
              required
              maxlength="28"
              pattern=".*\S.*"
              :value="m.role"
          /></label>
          <button class="primary" :disabled="busy">Save profile</button>
        </form>
        <template v-if="tree.medical">
          <h3>Medical records</h3>
          <template v-if="tree.role === 'Viewer'">
            <p v-for="(e, i) in m.entries" :key="i" class="wrap-anywhere">
              {{ e.group }} · {{ e.name }} · {{ e.detail }}
            </p>
            <p v-if="!m.entries.length">No records</p>
          </template>
          <details
            v-else
            v-for="(entry, i) in [...m.entries, null]"
            :key="tree.version + '-' + i"
          >
            <summary>{{ entry?.name ?? "Add record" }}</summary>
            <form @submit.prevent="save($event, m.id, i)">
              <template v-if="entry"
                >{{ entry.group
                }}<input type="hidden" name="group" :value="entry.group"
              /></template>
              <label v-else
                >Category<select name="group">
                  <option v-for="g in groups" :key="g">{{ g }}</option>
                </select></label
              >
              <label
                >Record name<input
                  name="title"
                  :value="entry?.name"
                  maxlength="70"
                  pattern=".*\S.*"
                  required
              /></label>
              <label
                >Notes<textarea
                  name="notes"
                  maxlength="240"
                  :value="entry?.detail"
                />
              </label>
              <button class="primary" :disabled="busy">Save record</button>
            </form>
          </details>
        </template>
      </details>
    </template>
  </dialog>
</template>
<style scoped>
form {
  display: grid;
  gap: 10px;
  padding: 12px 0;
}
summary {
  overflow-wrap: anywhere;
}
</style>
