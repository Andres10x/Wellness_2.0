<script setup lang="ts">
import { computed, ref } from "vue";
import { Users, RefreshCw, X } from "lucide-vue-next";
import { cloud } from "../cloud";
import {
  demo,
  demos,
  email,
  links,
  notice,
  switchDemo,
  sync,
  working,
} from "./connections";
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
function open() {
  person.value = available.value.find((m) => m.id === h.selected)?.id ?? "";
  address.value = "";
  dialog.value?.showModal();
  sync();
}
async function invite() {
  if (await sync("invite", person.value, address.value.trim().toLowerCase())) {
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
    <p>
      Connections share account emails only. Trees, notes and health records
      stay private.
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
