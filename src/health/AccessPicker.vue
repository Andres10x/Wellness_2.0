<script setup lang="ts">
import { ref } from "vue";
import { roles, privateAccess, type Access } from "./connections";
import { useHealth } from "./data";
const props = defineProps<{ initial?: Access }>();
const h = useHealth();
const grant = ref<Access>(
  props.initial
    ? {
        ...props.initial,
        ids: props.initial.ids.filter((id) =>
          h.data.members.some((m) => m.id === id),
        ),
      }
    : privateAccess(),
);
function shareFamily() {
  grant.value = { ...privateAccess(), role: "Viewer", all: true };
}
function changeRole() {
  grant.value.medical = false;
  grant.value.all = false;
}
const help = {
  Private: "Account emails only. No profiles shared.",
  "Family member": "Can edit only their linked profile in your tree.",
  Viewer: "Can read shared profiles.",
  Editor: "Can update names on shared profiles.",
  Administrator:
    "Can update names and relationship labels. Only you can manage access.",
};
function value() {
  const a = grant.value;
  if (a.role === "Private") return privateAccess();
  const all = a.role !== "Family member" && a.all;
  return { ...a, all, ids: all || a.role === "Family member" ? [] : a.ids };
}
defineExpose({ value, reset: () => (grant.value = privateAccess()) });
</script>
<template>
  <fieldset class="mt-4">
    <label
      >Access level<select v-model="grant.role" @change="changeRole">
        <option v-for="role in roles" :key="role">{{ role }}</option>
      </select></label
    >
    <p>{{ help[grant.role] }}</p>
    <button
      v-if="grant.role === 'Private'"
      type="button"
      class="secondary w-full mt-2"
      @click="shareFamily"
    >
      Share entire tree as Viewer
    </button>
    <template v-else>
      <template v-if="grant.role !== 'Family member'">
        <label
          >Profile access<select v-model="grant.all">
            <option :value="false">Selected family members</option>
            <option :value="true">Entire family tree</option>
          </select></label
        >
        <p v-if="grant.all">
          Everyone in your tree will appear automatically after acceptance,
          including relatives you add later.
        </p>
        <div v-else class="max-h-44 overflow-auto my-2">
          <label class="choice" v-for="m in h.data.members" :key="m.id"
            ><input
              type="checkbox"
              v-model="grant.ids"
              :value="m.id"
              :required="!grant.ids.length"
            />{{ m.name }} · {{ m.role }}</label
          >
        </div>
      </template>
      <label class="choice"
        ><input type="checkbox" v-model="grant.medical" />Include medical
        records and notes</label
      >
      <p v-if="grant.medical">
        {{
          grant.role === "Viewer"
            ? "Read only."
            : "Can read, add and edit records."
        }}
        Includes future entries.
      </p>
    </template>
  </fieldset>
</template>
<style scoped>
fieldset {
  max-height: none;
  overflow: visible;
}
button.secondary {
  white-space: normal;
}
label {
  display: block;
  margin: 10px 0;
}
label.choice {
  display: flex;
  overflow-wrap: anywhere;
}
select {
  margin-top: 6px;
}
</style>
