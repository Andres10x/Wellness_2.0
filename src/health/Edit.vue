<script setup lang="ts">
import { ageLabel, ageOf, localDay } from "./dates";
import { computed, ref, onMounted, watch, onBeforeUnmount } from "vue";
import { useRouter } from "vue-router";
import { surnameParts } from "./surnameColours";
import { attachFile, downloadFile } from "./medicalFiles";
import { cloud } from "../cloud";
import AvatarPicker from "./AvatarPicker.vue";
import { Paperclip, X } from "lucide-vue-next";
import { useHealth, groups, catalog, type Entry, type Member } from "./data";
const props = defineProps<{
  record?: boolean;
  index?: number;
  edit?: boolean;
  forInvitation?: boolean;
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
  birthDate = ref(props.edit ? (p.birthDate ?? "") : ""),
  deathDate = ref(props.edit ? (p.deathDate ?? "") : "");
const surnameCount = ref<Member["surnameCount"]>(
  props.edit ? p.surnameCount : undefined,
);
const surnames = computed(() => surnameParts(name.value));
const lifeStatus = ref<Member["lifeStatus"]>(
  props.edit ? p.lifeStatus : undefined,
);
const causeOfDeath = ref(
  lifeStatus.value === "Deceased" ? (p.causeOfDeath ?? "") : "",
);
const causes = computed(() =>
  Array.from(
    new Set([
      ...catalog,
      ...h.data.members.flatMap((m) =>
        m.entries.filter((e) => e.group === "Conditions").map((e) => e.name),
      ),
      "Heart attack",
      "Lung cancer",
      "Pancreatic cancer",
      "Pneumonia",
      "Unknown",
    ]),
  ).sort((a, b) => a.localeCompare(b)),
);
function reportedCause() {
  const value = causeOfDeath.value.trim().replace(/\s+/g, " ");
  if (lifeStatus.value !== "Deceased" || !value) return undefined;
  return (
    causes.value.find((c) => c.toLowerCase() === value.toLowerCase()) ?? value
  );
}
const linked = props.edit ? p.parents : [];
// Older records have parent IDs without an explicit Mom or Dad designation.
function initialParent(id: string | undefined, role: RegExp, other?: string) {
  if (id && linked.includes(id)) return id;
  const matches = h.data.members.filter(
    (m) => linked.includes(m.id) && m.id !== other && role.test(m.role),
  );
  return matches.length === 1 ? matches[0].id : "";
}
const momId = ref(initialParent(p.momId, /mother$/i, p.dadId));
const dadId = ref(initialParent(p.dadId, /father$/i, momId.value));
const initialMom = momId.value,
  initialDad = dadId.value;
const unassigned = ref(
  linked.filter((id) => id !== momId.value && id !== dadId.value),
);
const parents = computed(() =>
  [...unassigned.value, momId.value, dadId.value].filter(Boolean),
);
const group = ref<Entry["group"]>(existing?.group ?? "Conditions"),
  detail = ref(existing?.detail ?? ""),
  known = ref(""),
  onset = ref<number>(),
  ongoing = ref("");
const memberId = props.edit || props.record ? p.id : crypto.randomUUID();
const candidates = computed(() => {
  // A parent must never be the person being edited or their descendant.
  const children = new Map<string, string[]>();
  for (const m of h.data.members) {
    for (const parent of m.parents) {
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent)!.push(m.id);
    }
  }
  const excluded = new Set([memberId]);
  for (const id of excluded) {
    for (const child of children.get(id) ?? []) excluded.add(child);
  }
  return [...h.data.members]
    .map((m) => ({ ...m, descendant: excluded.has(m.id) }))
    .sort((a, b) => a.name.localeCompare(b.name));
});
function options(current: string, other: string) {
  return candidates.value.map((m) => {
    let reason = "";
    if (m.id === memberId) reason = "This profile";
    else if (m.descendant) reason = "Already a descendant";
    else if (m.id === other) reason = "Already selected as the other parent";
    else if (
      !current &&
      parents.value.length >= 2 &&
      !unassigned.value.includes(m.id)
    )
      reason = "Two parents already linked";
    return { ...m, reason };
  });
}
function assignParent() {
  unassigned.value = unassigned.value.filter(
    (id) => id !== momId.value && id !== dadId.value,
  );
}
const form = ref<HTMLFormElement>();
const incomplete = ref(false);
const dirty = ref(false);
const changed = ref(false);
const avatar = ref(props.edit ? p.avatar : undefined);
const preparing = ref(false);
const closing = ref(false);
const procedureDate = ref(existing?.procedureDate ?? "");
const documentDate = ref(existing?.documentDate ?? "");
const report = ref(existing?.document);
const fileError = ref("");
async function uploadReport(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file || preparing.value) return;
  fileError.value = "";
  if (!form.value?.reportValidity() || !valid()) {
    fileError.value =
      "Complete the required fields before attaching a document.";
    return;
  }
  preparing.value = true;
  try {
    report.value = await attachFile(file);
    dirty.value = true;
    persist();
  } catch (error) {
    fileError.value = error instanceof Error ? error.message : "Upload failed.";
  } finally {
    preparing.value = false;
  }
}
async function downloadReport() {
  if (!report.value) return;
  fileError.value = "";
  try {
    await downloadFile(report.value);
  } catch {
    fileError.value = "Document unavailable. Check your connection and retry.";
  }
}
function removeReport() {
  if (!form.value?.reportValidity() || !valid()) return;
  if (
    confirm("Remove this document from the record and delete its stored file?")
  ) {
    report.value = undefined;
    dirty.value = true;
    persist();
    fileError.value = "";
  }
}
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
    birthDate,
    deathDate,
    surnameCount,
    lifeStatus,
    causeOfDeath,
    momId,
    dadId,
    parents,
    group,
    detail,
    procedureDate,
    documentDate,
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
      procedureDate:
        group.value === "Procedures"
          ? procedureDate.value || undefined
          : undefined,
      documentDate: documentDate.value || undefined,
      document: report.value,
    });
    void h.update({ ...p, entries });
  } else {
    void h.update({
      id: memberId,
      avatar: avatar.value,
      name: name.value,
      age: props.edit && !birthDate.value ? p.age : undefined,
      birthDate: birthDate.value || undefined,
      deathDate:
        lifeStatus.value === "Deceased"
          ? deathDate.value || undefined
          : undefined,
      surnameCount:
        surnames.value.length === 2 ? surnameCount.value : undefined,
      lifeStatus: lifeStatus.value,
      causeOfDeath: reportedCause(),
      role: role.value,
      momId: momId.value || undefined,
      dadId: dadId.value || undefined,
      momName: props.edit && momId.value === initialMom ? p.momName : undefined,
      dadName: props.edit && dadId.value === initialDad ? p.dadName : undefined,
      parents: parents.value,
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
    if (changed.value && !props.record && !props.forInvitation)
      h.show(memberId);
    emit("close", changed.value ? memberId : undefined);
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
  if (preparing.value || dirty.value || h.pending) {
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
    :class="{ 'record-dialog': record }"
    aria-labelledby="dialogTitle"
    @cancel.prevent="finish(true)"
  >
    <form
      :inert="closing || (record && preparing)"
      ref="form"
      @submit.prevent="finish()"
    >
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
        <label v-if="group === 'Procedures'"
          >Procedure date<input
            type="date"
            v-model="procedureDate"
            min="0001-01-01"
            max="9999-12-31"
        /></label>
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
              :max="ageOf(p)"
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
        <fieldset class="record-document">
          <legend>Medical document <span>· Optional</span></legend>
          <p id="file-format">PDF, JPEG or PNG · Up to 5 MB</p>
          <div class="document-controls">
            <label
              >Document date<input
                type="date"
                v-model="documentDate"
                min="0001-01-01"
                max="9999-12-31"
            /></label>
            <label v-if="!report" class="secondary attach">
              <Paperclip aria-hidden="true" />Attach document
              <input
                type="file"
                accept="application/pdf,image/jpeg,image/png"
                aria-describedby="file-format"
                @change="uploadReport"
              />
            </label>
          </div>
          <template v-if="report">
            <p class="wrap-anywhere">{{ report.name }}</p>
            <div class="flex flex-wrap gap-2 my-2">
              <button type="button" class="secondary" @click="downloadReport">
                Download
              </button>
              <button type="button" @click="removeReport">Remove file</button>
            </div>
          </template>
          <p>
            {{
              cloud ? "Private to your account" : "Stored in this browser only"
            }}
          </p>
          <p v-if="fileError" role="alert">{{ fileError }}</p>
        </fieldset>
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
        <label v-if="surnames.length === 2"
          >Surname colours
          <select v-model="surnameCount">
            <option :value="undefined">
              Automatic · Match family surnames
            </option>
            <option :value="1">One · {{ surnames[1] }}</option>
            <option :value="2">
              Two · {{ surnames[0] }} / {{ surnames[1] }}
            </option>
          </select>
        </label>
        <label
          >Life status<select v-model="lifeStatus">
            <option :value="undefined">Unspecified</option>
            <option>Alive</option>
            <option>Deceased</option>
          </select></label
        >
        <label
          >Date of birth<input
            type="date"
            v-model="birthDate"
            min="0001-01-01"
            :max="localDay()"
            :required="!edit || !!p.birthDate"
        /></label>
        <p
          v-if="
            birthDate &&
            birthDate <= localDay() &&
            (lifeStatus !== 'Deceased' ||
              (deathDate >= birthDate && deathDate <= localDay()))
          "
        >
          {{ ageLabel({ birthDate, deathDate, lifeStatus }) }}
        </p>
        <p v-if="edit && !birthDate && p.age !== undefined">
          Previously recorded age · {{ p.age }}. Leave the date blank if
          unknown.
        </p>
        <template v-if="lifeStatus === 'Deceased'">
          <label
            >Date of death<input
              type="date"
              v-model="deathDate"
              :min="birthDate || '0001-01-01'"
              :max="localDay()"
          /></label>
          <p v-if="deathDate && deathDate < birthDate" role="alert">
            Date of death cannot be before birth.
          </p>
          <p v-else-if="!deathDate">Leave blank if the date is unknown.</p>
          <label
            >Cause of death
            <input
              v-model="causeOfDeath"
              list="death-causes"
              maxlength="120"
              autocomplete="off"
              placeholder="Select or enter a cause"
              aria-describedby="cause-help"
            />
          </label>
          <datalist id="death-causes">
            <option v-for="cause in causes" :key="cause" :value="cause" />
          </datalist>
          <p id="cause-help">
            Enter the reported cause. If uncertain, choose Unknown or leave
            blank.
          </p>
        </template>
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
        <fieldset>
          <legend>Parents in this tree</legend>
          <label
            >Mom’s name
            <select v-model="momId" @change="assignParent">
              <option value="">Not selected</option>
              <option
                v-for="m in options(momId, dadId)"
                :key="m.id"
                :value="m.id"
                :disabled="!!m.reason"
              >
                {{ m.name }} ·
                {{ m.reason || m.role + " · " + (ageOf(m) ?? "Age unknown") }}
              </option>
            </select>
          </label>
          <p v-if="edit && !momId && p.momName">
            Previously entered for Mom: {{ p.momName }}
          </p>
          <label
            >Dad’s name
            <select v-model="dadId" @change="assignParent">
              <option value="">Not selected</option>
              <option
                v-for="m in options(dadId, momId)"
                :key="m.id"
                :value="m.id"
                :disabled="!!m.reason"
              >
                {{ m.name }} ·
                {{ m.reason || m.role + " · " + (ageOf(m) ?? "Age unknown") }}
              </option>
            </select>
          </label>
          <p v-if="edit && !dadId && p.dadName">
            Previously entered for Dad: {{ p.dadName }}
          </p>
          <label v-for="id in unassigned" :key="id" class="choice">
            <input type="checkbox" v-model="unassigned" :value="id" />
            Keep linked parent
            {{
              h.data.members.find((m) => m.id === id)?.name ?? "(unavailable)"
            }}
          </label>
          <p>
            Choose existing family members to update the tree. Add missing
            relatives first.
          </p>
        </fieldset>
      </template>
      <p v-if="h.error" role="alert">{{ h.error }}</p>
      <p v-else role="status">
        {{
          record && preparing
            ? "Uploading document…"
            : dirty && incomplete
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

<style scoped>
.record-document {
  min-width: 0;
  max-height: none;
  overflow: visible;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
}
legend {
  padding: 0 4px;
}
legend span {
  font-weight: 400;
  color: var(--muted);
}
.document-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 10px;
  margin: 10px 0;
}
.document-controls label {
  margin: 0;
  min-width: 0;
  flex: 1 1 170px;
}
.attach {
  display: flex;
  justify-content: center;
  align-items: center;
  position: relative;
  padding-inline: 8px;
  gap: 6px;
  border-radius: 9px;
}
.attach > * {
  margin: 0;
}
.attach input {
  position: absolute;
  inset: 0;
  height: 100%;
  opacity: 0;
  cursor: pointer;
}
.attach:focus-within {
  outline: 3px solid #549ce7;
  outline-offset: 2px;
}
@media (max-width: 480px) {
  .record-dialog {
    max-height: 94dvh;
    padding: 16px;
  }
  .record-dialog form > label,
  .record-document {
    margin: 10px 0;
  }
}
</style>
