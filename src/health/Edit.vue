<script setup lang="ts">
import { ref, onMounted, watch, onBeforeUnmount } from "vue";
import { useRouter } from "vue-router";
import AvatarPicker from "./AvatarPicker.vue";
import { X } from "lucide-vue-next";
import { useHealth, groups, catalog, type Entry } from "./data";
const props = defineProps<{
  record?: boolean;
  index?: number;
  edit?: boolean;
}>();
const emit = defineEmits(["close"]);
const h = useHealth(),
  p = h.current;
const existing = props.index === undefined ? undefined : p.entries[props.index];
const dialog = ref<HTMLDialogElement>();
onMounted(() => dialog.value?.showModal());
const relationships = {
  Parents: [
    "Mother",
    "Father",
    "Parent",
    "Adoptive mother",
    "Adoptive father",
    "Adoptive parent",
    "Stepmother",
    "Stepfather",
    "Stepparent",
  ],
  Siblings: [
    "Sister",
    "Brother",
    "Sibling",
    "Half-sister",
    "Half-brother",
    "Half-sibling",
    "Stepsister",
    "Stepbrother",
    "Stepsibling",
  ],
  Children: [
    "Daughter",
    "Son",
    "Child",
    "Adopted child",
    "Stepdaughter",
    "Stepson",
    "Stepchild",
  ],
  Partners: ["Spouse", "Partner", "Wife", "Husband"],
  Grandparents: [
    "Grandmother",
    "Grandfather",
    "Grandparent",
    "Great-grandmother",
    "Great-grandfather",
    "Great-grandparent",
  ],
  Grandchildren: [
    "Granddaughter",
    "Grandson",
    "Grandchild",
    "Great-grandchild",
  ],
  "Extended family": [
    "Aunt",
    "Uncle",
    "Cousin",
    "Niece",
    "Nephew",
    "In-law",
    "Other relative",
  ],
  Other: ["Guardian", "Other", "Unknown"],
};
const self = props.edit && p.id === "7";
const choices = Object.values(relationships).flat();
const previous = props.edit
  ? choices.find((r) => r.toLowerCase() === p.role.toLowerCase())
  : undefined;
const name = ref(existing?.name ?? (props.edit ? p.name : "")),
  role = ref(self ? "You" : (previous ?? "")),
  age = ref<number | undefined>(props.edit ? p.age : undefined);
// Only the user's own parent roles identify Mom and Dad unambiguously.
function linkedName(role: string) {
  if (!self) return "";
  const matches = h.data.members.filter(
    (m) => p.parents.includes(m.id) && m.role === role,
  );
  return matches.length === 1 ? matches[0].name : "";
}
const mother = linkedName("Mother"),
  father = linkedName("Father");
const momName = ref(props.edit ? (p.momName ?? mother) : "");
const dadName = ref(props.edit ? (p.dadName ?? father) : "");
const parents = ref<string[]>([]),
  group = ref<Entry["group"]>(existing?.group ?? "Conditions"),
  detail = ref(existing?.detail ?? ""),
  known = ref(""),
  onset = ref<number>(),
  ongoing = ref("");
const memberId = props.edit || props.record ? p.id : crypto.randomUUID();
const form = ref<HTMLFormElement>();
const incomplete = ref(false);
const dirty = ref(false);
const changed = ref(false);
const avatar = ref(props.edit ? p.avatar : undefined);
const preparing = ref(false);
const closing = ref(false);
let timer: number;
function valid() {
  return Boolean(
    form.value?.checkValidity() &&
    name.value.trim() &&
    (props.record || self || choices.includes(role.value)),
  );
}
watch(
  [
    avatar,
    name,
    role,
    age,
    momName,
    dadName,
    parents,
    group,
    detail,
    known,
    onset,
    ongoing,
  ],
  () => {
    dirty.value = true;
    clearTimeout(timer);
    incomplete.value = !valid();
    if (!incomplete.value) timer = window.setTimeout(persist, 450);
  },
  { flush: "post" },
);
function persist() {
  clearTimeout(timer);
  if (!dirty.value || !valid()) return;
  dirty.value = false;
  changed.value = true;
  if (props.record) {
    const entries = [...p.entries];
    const condition = group.value === "Conditions" && !existing;
    const notes = [
      condition && known.value === "yes"
        ? "First recorded at age " + onset.value
        : "",
      condition ? ongoing.value : "",
      detail.value.trim(),
    ]
      .filter(Boolean)
      .join(" · ");
    entries.splice(props.index ?? entries.length, existing ? 1 : 0, {
      group: group.value,
      name: name.value,
      detail: notes,
    });
    void h.update({ ...p, entries });
  } else {
    void h.update({
      id: memberId,
      avatar: avatar.value,
      name: name.value,
      age: age.value!,
      role: role.value,
      momName:
        momName.value.trim() === mother ? undefined : momName.value.trim(),
      dadName:
        dadName.value.trim() === father ? undefined : dadName.value.trim(),
      parents: props.edit ? p.parents : parents.value,
      entries: props.edit ? p.entries : [],
    });
  }
}
async function finish(discardIncomplete = false) {
  if (closing.value || preparing.value) return;
  if (
    dirty.value &&
    !valid() &&
    !(
      discardIncomplete &&
      confirm("Discard incomplete changes? Previously saved edits will remain.")
    )
  )
    return;
  closing.value = true;
  persist();
  if (await h.flush()) {
    if (changed.value && !props.record) h.show(memberId);
    emit("close");
  }
  closing.value = false;
}
function leave() {
  if (preparing.value) return false;
  if (dirty.value && !valid()) return confirm("Discard incomplete changes?");
  persist();
  return h.flush();
}
const removeGuard = useRouter().beforeEach(leave);
function warn(e: BeforeUnloadEvent) {
  persist();
  if (dirty.value || h.pending) {
    e.preventDefault();
    e.returnValue = true;
  }
}
function hidden() {
  if (document.hidden) persist();
}
window.addEventListener("beforeunload", warn);
document.addEventListener("visibilitychange", hidden);
onBeforeUnmount(() => {
  removeGuard();
  clearTimeout(timer);
  window.removeEventListener("beforeunload", warn);
  document.removeEventListener("visibilitychange", hidden);
});
</script>
<template>
  <dialog
    ref="dialog"
    aria-labelledby="dialogTitle"
    @cancel.prevent="finish(true)"
  >
    <form :inert="closing" ref="form" @submit.prevent="finish()">
      <div class="flex justify-between items-center">
        <h2 id="dialogTitle">
          {{
            record
              ? existing
                ? "Edit record"
                : "Add record"
              : edit
                ? "Edit profile"
                : "Add member"
          }}
        </h2>
        <button type="button" aria-label="Close dialog" @click="finish(true)">
          <X />
        </button>
      </div>
      <p>{{ record ? p.name + " · " : "" }}Use fictional information only.</p>
      <template v-if="record">
        <label
          >Category<select v-model="group">
            <option v-for="g in groups" :key="g">{{ g }}</option>
          </select></label
        >
        <label
          >{{ group === "Conditions" ? "Condition" : "Record name"
          }}<input
            v-model="name"
            required
            maxlength="70"
            :list="group === 'Conditions' ? 'catalog' : undefined"
            placeholder="Search or enter a name"
        /></label>
        <datalist id="catalog">
          <option v-for="c in catalog" :key="c">{{ c }}</option>
        </datalist>
        <template v-if="group === 'Conditions' && !existing">
          <label
            >Is the age at first record known?<select v-model="known" required>
              <option value="">Choose an answer</option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select></label
          >
          <label v-if="known === 'yes'"
            >Age at first record<input
              v-model.number="onset"
              type="number"
              min="0"
              :max="p.age"
              required
          /></label>
          <label
            >Current status<select v-model="ongoing" required>
              <option value="">Choose a status</option>
              <option>Ongoing</option>
              <option>Past</option>
              <option>Unknown</option>
            </select></label
          >
        </template>
        <label
          >Notes<textarea v-model="detail" :maxlength="existing ? 240 : 175" />
        </label>
      </template>
      <template v-else>
        <AvatarPicker
          v-if="edit"
          :id="memberId"
          v-model="avatar"
          v-model:busy="preparing"
        />
        <label>Full name<input v-model="name" required maxlength="45" /></label>
        <label
          >Age<input
            v-model.number="age"
            type="number"
            min="0"
            max="120"
            required
        /></label>
        <label
          >Relationship to you
          <select v-model="role" required :disabled="self">
            <option v-if="self">You</option>
            <template v-else>
              <option value="" disabled>Select a relationship</option>
              <optgroup
                v-for="(items, label) in relationships"
                :key="label"
                :label="label"
              >
                <option v-for="item in items" :key="item" :value="item">
                  {{ item }}
                </option>
              </optgroup>
            </template>
          </select>
        </label>
        <p v-if="edit && !self && !previous">
          Previous relationship was “{{ p.role }}”. Choose a listed option to
          save.
        </p>
        <div class="grid grid-cols-2 gap-3">
          <label
            >Mom’s name<input
              v-model="momName"
              maxlength="45"
              placeholder="Optional"
          /></label>
          <label
            >Dad’s name<input
              v-model="dadName"
              maxlength="45"
              placeholder="Optional"
          /></label>
        </div>
        <p>Names are for this profile only. Family links stay unchanged.</p>
        <fieldset v-if="!edit">
          <legend>Parents in this tree (up to two)</legend>
          <label
            class="choice"
            v-for="m in h.data.members.filter((m) => m.id !== memberId)"
            :key="m.id"
            ><input
              type="checkbox"
              :value="m.id"
              v-model="parents"
              :disabled="parents.length >= 2 && !parents.includes(m.id)"
            />{{ m.name }}</label
          >
        </fieldset>
      </template>
      <p v-if="h.error" role="alert">{{ h.error }}</p>
      <p v-else role="status">
        {{
          dirty && incomplete
            ? "Complete the required fields to autosave."
            : dirty || h.saving
              ? "Saving…"
              : changed
                ? "Saved"
                : "Changes save automatically."
        }}
      </p>
      <button :disabled="preparing" class="primary w-full">
        {{ h.error && h.pending ? "Retry save" : "Done" }}
      </button>
    </form>
  </dialog>
</template>
