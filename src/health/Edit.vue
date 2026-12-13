<script setup lang="ts">
import { ref, onMounted } from "vue";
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
const name = ref(existing?.name ?? (props.edit ? p.name : "")),
  role = ref(props.edit ? p.role : ""),
  age = ref<number | undefined>(props.edit ? p.age : undefined);
const parents = ref<string[]>([]),
  group = ref<Entry["group"]>(existing?.group ?? "Conditions"),
  detail = ref(existing?.detail ?? ""),
  known = ref(""),
  onset = ref<number>(),
  ongoing = ref(""),
  message = ref("");
function submit() {
  if (!name.value.trim() || (!props.record && !role.value.trim())) {
    message.value = "Enter a name and any required relationship.";
    return;
  }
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
    if (!h.update({ ...p, entries })) {
      message.value = h.error;
      return;
    }
  } else {
    const id = props.edit ? p.id : crypto.randomUUID();
    if (
      !h.update({
        id,
        name: name.value,
        age: age.value!,
        role: role.value,
        parents: props.edit ? p.parents : parents.value,
        entries: props.edit ? p.entries : [],
      })
    ) {
      message.value = h.error;
      return;
    }
    h.show(id);
  }
  emit("close");
}
</script>
<template>
  <dialog ref="dialog" aria-labelledby="dialogTitle" @cancel="emit('close')">
    <form @submit.prevent="submit">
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
        <button type="button" aria-label="Close dialog" @click="emit('close')">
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
          >Relationship to you<input
            v-model="role"
            :readonly="edit && p.id === '7'"
            required
            maxlength="28"
        /></label>
        <fieldset v-if="!edit">
          <legend>Parents in this tree (up to two)</legend>
          <label class="choice" v-for="m in h.data.members" :key="m.id"
            ><input
              type="checkbox"
              :value="m.id"
              v-model="parents"
              :disabled="parents.length >= 2 && !parents.includes(m.id)"
            />{{ m.name }}</label
          >
        </fieldset>
      </template>
      <p role="alert">{{ message }}</p>
      <button class="primary w-full">
        Save {{ record ? "record" : "member" }}
      </button>
    </form>
  </dialog>
</template>
