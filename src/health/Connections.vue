<script setup lang="ts">
import { computed, ref } from "vue";
import { Users, RefreshCw, X } from "lucide-vue-next";
import { cloud } from "../cloud";
import {
  type Connection,
  accessReady,
  privateAccess,
  demo,
  demos,
  email,
  links,
  notice,
  switchDemo,
  sync,
  working,
} from "./connections";
import AccessPicker from "./AccessPicker.vue";
import SharedProfiles from "./SharedProfiles.vue";
import Edit from "./Edit.vue";
import { useHealth } from "./data";
const h = useHealth(),
  dialog = ref<HTMLDialogElement>(),
  person = ref(""),
  address = ref(""),
  choices = ref<Record<string, string>>({});
const available = computed(() =>
  h.data.members.filter(
    (m) => m.id !== "7" && !links.value.some((l) => l.member === m.id),
  ),
);
const incoming = computed(
  () => links.value.filter((l) => l.state === "Incoming").length,
);
const addingFor = ref("");
function added(id?: string) {
  if (id && available.value.some((m) => m.id === id))
    choices.value[addingFor.value] = id;
  addingFor.value = "";
}
function selected(link: string) {
  return available.value.some((m) => m.id === choices.value[link]);
}
async function accept(link: string) {
  if (!selected(link) || working.value) return;
  if (await sync("accept", choices.value[link], "", link))
    delete choices.value[link];
}
const sharing = ref<Connection>(),
  editing = ref<Connection>();
const picker = ref<InstanceType<typeof AccessPicker>>();
const settings = ref<InstanceType<typeof AccessPicker>[]>([]);
async function permissions(l: Connection) {
  const grant = settings.value[0]?.value();
  if (!grant || !(await ready())) return;
  if (await sync("permissions", "", "", l.id, grant)) editing.value = undefined;
}
async function ready() {
  if (!(await h.flush())) {
    notice.value = "Save your tree before changing access.";
    return false;
  }
  if (cloud) return true;
  // Persist the demo seed once so another fictional account can read it.
  try {
    const key = "kinwell.demo.v1" + (demo === demos[0] ? "" : "." + demo);
    if (!localStorage.getItem(key))
      localStorage.setItem(key, JSON.stringify(h.data));
    return true;
  } catch {
    notice.value = "Demo storage unavailable.";
    return false;
  }
}
function open() {
  editing.value = undefined;
  picker.value?.reset();
  person.value = available.value.find((m) => m.id === h.selected)?.id ?? "";
  address.value = "";
  dialog.value?.showModal();
  sync();
}
async function invite() {
  const grant = accessReady.value ? picker.value?.value() : privateAccess();
  const member = person.value,
    recipient = address.value.trim().toLowerCase();
  if (!grant || !(await ready())) return;
  if (await sync("invite", member, recipient, undefined, grant)) {
    picker.value?.reset();
    person.value = "";
    address.value = "";
  }
}
function draft(to: string) {
  const body =
    "I invited you to connect on Kinwell. Sign in with this email address and open Family links to review the invitation. It expires in seven days. Use fictional data only. " +
    location.origin +
    location.pathname;
  return (
    "mailto:" +
    encodeURIComponent(to) +
    "?subject=Kinwell%20invitation&body=" +
    encodeURIComponent(body)
  );
}
</script>
<template>
  <button class="secondary launcher" aria-label="Family links" @click="open">
    <Users />{{ cloud ? "Family links" : "Demo links"
    }}<b v-if="incoming">{{ incoming }}</b>
  </button>
  <dialog ref="dialog" aria-labelledby="links-title">
    <div class="flex items-center justify-between">
      <h2 id="links-title">Family links</h2>
      <div class="flex">
        <button
          aria-label="Refresh invitations"
          @click="sync()"
          :disabled="working"
        >
          <RefreshCw /></button
        ><button aria-label="Close family links" @click="dialog?.close()">
          <X />
        </button>
      </div>
    </div>
    <template v-if="!cloud"
      ><p>
        Fictional accounts on this browser only. No emails are sent. Switch
        accounts to try accepting an invitation.
      </p>
      <label
        >Demo account<select
          :disabled="h.pending"
          :value="demo"
          @change="switchDemo(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="d in demos" :key="d">{{ d }}</option>
        </select></label
      ></template
    >
    <div v-else class="flex items-center justify-between">
      <span>{{ email }}</span><button
        :disabled="h.pending"
        @click="cloud.auth.signOut({ scope: 'local' })"
      >
        Sign out
      </button>
    </div>
    <p v-if="accessReady">
      Private links share account emails only. Other levels share names and
      relationships after acceptance. Dates, documents and wearable data stay
      private.
    </p>
    <p v-else>
      Profile sharing is unavailable. New links share account emails only.
    </p>
    <p role="alert">{{ notice }}</p>
    <div v-for="l in links" :key="l.id" class="linkbox">
      <b>{{ l.email }}</b>
      <p>
        {{ l.state }} ·
        {{
          h.data.members.find((m) => m.id === l.member)?.name ??
          "Invitation to connect"
        }}
      </p>
      <p v-if="accessReady">
        {{ l.manager ? "Access you grant" : "Your access" }} ·
        {{ l.access.role }}
      </p>
      <p v-if="l.access.role !== 'Private'">
        {{
          l.access.role === "Family member"
            ? "Linked profile only"
            : l.access.all
              ? "Entire family tree"
              : "Selected family members"
        }}
        · {{ l.access.medical ? "Medical records included" : "Profiles only" }}
      </p>
      <template v-if="l.manager">
        <form v-if="editing?.id === l.id" @submit.prevent="permissions(l)">
          <AccessPicker ref="settings" :initial="l.access" />
          <div class="flex gap-2">
            <button class="primary" :disabled="working">Save access</button
            ><button type="button" @click="editing = undefined">Cancel</button>
          </div>
        </form>
        <button v-else class="secondary" @click="editing = l">
          Manage access
        </button>
      </template>
      <button
        v-else-if="l.state === 'Connected' && l.access.role !== 'Private'"
        class="secondary"
        @click="sharing = l"
      >
        View shared profiles
      </button>
      <template v-if="l.state === 'Incoming'">
        <label v-if="available.length"
          >Who is this in your tree?<select v-model="choices[l.id]">
            <option disabled :value="undefined">Select a family member</option>
            <option v-for="m in available" :key="m.id" :value="m.id">
              {{ m.name }} · {{ m.role }}
            </option>
          </select></label
        >
        <p v-else>
          Add the sender to your tree, then confirm the invitation here.
        </p>
        <button
          v-if="!selected(l.id)"
          :class="available.length ? 'secondary' : 'primary'"
          :disabled="working"
          @click="addingFor = l.id"
        >
          {{ available.length ? "Add a new member" : "Add member to accept" }}
        </button>
        <button
          v-else
          class="primary"
          :disabled="working"
          @click="accept(l.id)"
        >
          Accept invitation
        </button>
      </template>
      <a v-if="cloud && l.state === 'Pending'" :href="draft(l.email)"
        >Open invitation in email app</a
      >
      <button :disabled="working" @click="sync('remove', '', '', l.id)">
        {{
          l.state === "Incoming"
            ? "Decline"
            : l.state === "Connected"
              ? "Disconnect"
              : "Cancel invitation"
        }}
      </button>
    </div>
    <h3>Invite a relative</h3>
    <form v-if="available.length" @submit.prevent="invite">
      <label
        >Family member<select required v-model="person">
          <option value="" disabled>Select a person</option>
          <option v-for="m in available" :key="m.id" :value="m.id">
            {{ m.name }} · {{ m.role }}
          </option>
        </select></label
      >
      <label
        >Relative’s email<input
          v-if="cloud"
          v-model.trim="address"
          type="email"
          required
          maxlength="254"
          autocomplete="off"
        /><select v-else v-model="address" required>
          <option disabled value="">Choose a demo account</option>
          <option v-for="d in demos.filter((a) => a !== demo)" :key="d">
            {{ d }}
          </option>
        </select></label
      >
      <AccessPicker v-if="accessReady" ref="picker" />
      <p v-if="cloud">
        Creates an in-app invitation for seven days. Use the email draft to
        notify your relative.
      </p>
      <button class="primary w-full mt-4" :disabled="working">
        Create invitation
      </button>
    </form>
    <p v-else>Add a relative to your family tree to invite them.</p>
  </dialog>
  <SharedProfiles
    v-if="sharing"
    :link="sharing"
    @close="
      sharing = undefined;
      sync();
    "
  />
  <Edit v-if="addingFor" for-invitation @close="added" />
</template>
<style scoped>
.linkbox {
  background: #f1f7fa;
  padding: 14px;
  border-radius: 10px;
  margin-top: 12px;
  overflow-wrap: anywhere;
}
label {
  display: block;
  margin-top: 12px;
}
select {
  margin-top: 6px;
}
.launcher {
  font-size: 13px;
  padding: 8px;
  gap: 6px;
}
@media (max-width: 1050px) {
  .launcher {
    font-size: 11px;
  }
}
</style>
