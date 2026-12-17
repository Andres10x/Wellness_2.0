<script setup lang="ts">
import { computed, ref, onMounted } from "vue";
import {
  incoming,
  joining,
  acceptAndImport,
  invitationScope,
} from "./invitations";
import { Users, UserPlus, Mail, RefreshCw, ShieldCheck } from "lucide-vue-next";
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
import { portrait, useHealth } from "./data";
const h = useHealth(),
  heading = ref<HTMLHeadingElement>(),
  person = ref(""),
  address = ref(""),
  choices = ref<Record<string, string>>({});
const available = computed(() =>
  h.data.members.filter(
    (m) => m.id !== "7" && !links.value.some((l) => l.member === m.id),
  ),
);
const busy = computed(() => working.value || joining.value);
const sortedLinks = computed(() => [
  ...incoming.value,
  ...links.value.filter((l) => l.state !== "Incoming"),
]);

const members = computed(() => new Map(h.data.members.map((m) => [m.id, m])));
function scope(l: Connection) {
  if (l.manager && l.access.role === "Family member")
    return "Linked profile only";
  if (l.manager && !l.access.all) {
    const count = l.access.ids.filter((id) => members.value.has(id)).length;
    return count + " of " + members.value.size + " profiles";
  }
  return invitationScope(l.access);
}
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
  if (!selected(link) || busy.value || !(await ready())) return;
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
onMounted(() => {
  h.panel = false;
  person.value = available.value.find((m) => m.id === h.selected)?.id ?? "";
  heading.value?.focus({ preventScroll: true });
  if (!busy.value) void sync();
});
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
    "I invited you to connect on Kinwell. Verify this email address and accept during profile setup or in Family links. Shared relatives will appear automatically. The invitation expires in seven days. Use fictional data only. " +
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
  <section class="page links-page" aria-labelledby="links-title">
    <div class="title">
      <div class="min-w-0">
        <h1 ref="heading" id="links-title" tabindex="-1">Family links</h1>
        <p v-if="cloud" class="wrap-anywhere">{{ email }}</p>
        <p v-else>Demo accounts share fictional data in this browser only.</p>
      </div>
      <button
        class="secondary"
        aria-label="Refresh invitations"
        @click="sync()"
        :disabled="busy"
      >
        <RefreshCw
          :class="{ 'animate-spin': working }"
          aria-hidden="true"
        />Refresh
      </button>
    </div>
    <label v-if="!cloud" class="demo-switch"
      >Demo account
      <select
        :disabled="h.pending || busy"
        :value="demo"
        @change="switchDemo(($event.target as HTMLSelectElement).value)"
      >
        <option v-for="d in demos" :key="d">{{ d }}</option>
      </select>
    </label>
    <p v-if="notice" role="alert">{{ notice }}</p>
    <div class="columns">
      <section aria-labelledby="connections-heading">
        <h2 id="connections-heading">
          <Users aria-hidden="true" />Connections
          <span v-if="links.length" class="total">{{ links.length }}</span>
        </h2>
        <div class="empty" v-if="!links.length">
          <template v-if="working">Checking for invitations…</template>
          <template v-else-if="!notice">
            <strong>No family links yet</strong>
            <p>
              Invite someone from your tree. Invitations you receive will appear
              here too.
            </p>
          </template>
          <template v-else>Refresh to check your connections.</template>
        </div>
        <article v-for="l in sortedLinks" :key="l.id" class="linkbox">
          <div class="person">
            <img
              v-if="l.member && members.has(l.member)"
              :src="portrait(l.member, members.get(l.member)?.avatar)"
              alt=""
            />
            <span v-else class="mail"><Mail aria-hidden="true" /></span>
            <div class="min-w-0">
              <h3>
                {{
                  (l.member && members.get(l.member)?.name) ||
                  "Invitation to connect"
                }}
              </h3>
              <p>{{ l.email }}</p>
            </div>
            <span class="state" :class="l.state">{{ l.state }}</span>
          </div>
          <div v-if="accessReady" class="grant">
            <strong
              >{{ l.manager ? "Access you grant" : "Your access" }} ·
              {{ l.access.role }}</strong
            >
            <p v-if="l.access.role !== 'Private'">
              {{ scope(l) }} ·
              {{
                l.access.medical ? "Medical records included" : "Profiles only"
              }}
            </p>
            <p v-else>Account emails only</p>
          </div>
          <div class="actions">
            <template v-if="l.manager">
              <form
                class="w-full"
                v-if="editing?.id === l.id"
                @submit.prevent="permissions(l)"
              >
                <AccessPicker ref="settings" :initial="l.access" />
                <div class="flex gap-2">
                  <button class="primary" :disabled="busy">Save access</button
                  ><button type="button" @click="editing = undefined">
                    Cancel
                  </button>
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
            <div v-if="l.state === 'Incoming'" class="w-full">
              <p v-if="l.access.role === 'Private'">
                Accept to link the sender. They can share relatives later.
              </p>
              <p v-else-if="l.access.role === 'Family member'">
                Only your profile in their tree is available.
              </p>
              <p v-else>
                All relatives shared with you will appear in your tree
                automatically.
              </p>
              <label v-if="available.length"
                >Who is this in your tree?<select v-model="choices[l.id]">
                  <option :value="undefined">
                    Add the sender automatically
                  </option>
                  <option v-for="m in available" :key="m.id" :value="m.id">
                    {{ m.name }} · {{ m.role }}
                  </option>
                </select></label
              >
              <template v-if="!selected(l.id)">
                <p v-if="available.length">
                  If the sender is already in your tree, select them to avoid a
                  duplicate.
                </p>
                <button
                  class="primary mt-3"
                  :disabled="busy"
                  @click="acceptAndImport(l.id)"
                >
                  {{
                    l.access.role === "Private" ||
                    l.access.role === "Family member"
                      ? "Accept and add sender"
                      : "Accept and import"
                  }}
                </button>
                <button
                  class="secondary"
                  :disabled="busy"
                  @click="addingFor = l.id"
                >
                  Enter sender details manually
                </button>
              </template>
              <button
                v-else
                class="primary"
                :disabled="busy"
                @click="accept(l.id)"
              >
                Accept invitation
              </button>
            </div>
            <a v-if="cloud && l.state === 'Pending'" :href="draft(l.email)"
              >Open invitation in email app</a
            >
            <button
              v-if="editing?.id !== l.id"
              class="remove"
              :disabled="busy"
              @click="sync('remove', '', '', l.id)"
            >
              {{
                l.state === "Incoming"
                  ? "Decline"
                  : l.state === "Connected"
                    ? "Disconnect"
                    : "Cancel invitation"
              }}
            </button>
          </div>
        </article>
        <div class="privacy">
          <ShieldCheck aria-hidden="true" />
          <p v-if="accessReady">
            You choose which profiles to share. Medical records require separate
            permission. Dates, documents and wearable data stay private.
          </p>
          <p v-else>
            Profile sharing is unavailable. New links share account emails only.
          </p>
        </div>
      </section>
      <section class="invite" aria-labelledby="invite-heading">
        <h2 id="invite-heading">
          <UserPlus aria-hidden="true" />Invite a relative
        </h2>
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
          <button class="primary w-full mt-4" :disabled="busy">
            Create invitation
          </button>
        </form>
        <p v-else>Add a relative to your family tree to invite them.</p>
      </section>
    </div>
  </section>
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
.links-page {
  margin-block: 0;
  width: min(100%, 1100px);
  padding: clamp(16px, 3vw, 32px);
}
.title,
.person,
h2,
.privacy,
.actions,
.demo-switch {
  display: flex;
  align-items: center;
  gap: 10px;
}
.title {
  justify-content: space-between;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--line);
  margin-bottom: 24px;
}
h1 {
  margin: 0;
  outline: none;
}
h2 {
  margin-bottom: 16px;
}
h2 svg,
.privacy svg {
  color: var(--sea);
  width: 21px;
  height: 21px;
}
h3 {
  margin: 0;
}
.total {
  font-size: 14px;
  color: var(--muted);
}
.demo-switch {
  flex-wrap: wrap;
  margin-bottom: 20px;
}
.demo-switch select {
  width: auto;
  max-width: 100%;
  margin: 0;
}
.columns {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(340px, 1fr);
  align-items: start;
  gap: clamp(18px, 3vw, 36px);
}
.invite,
.linkbox,
.empty {
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: clamp(15px, 2vw, 22px);
  overflow-wrap: anywhere;
}
.empty {
  border-style: dashed;
  background: #f8fbfd;
}
.linkbox + .linkbox {
  margin-top: 14px;
}
.person {
  flex-wrap: wrap;
}
.person > div {
  flex: 1 1 140px;
}
.person img,
.mail {
  width: 42px;
  height: 42px;
  border-radius: 50%;
}
.mail {
  display: grid;
  place-items: center;
  color: var(--sea);
  background: #e5f7f4;
}
.state {
  padding: 5px 9px;
  font-size: 12px;
  font-weight: 600;
  background: #e6f7f4;
  color: #006761;
  border-radius: 20px;
}
.state.Pending {
  background: #fff4dc;
  color: #865004;
}
.state.Incoming {
  background: #e9f2ff;
  color: #26568a;
}
.grant {
  margin-block: 16px;
  background: #f2f7fb;
  padding: 12px 14px;
  border-radius: 10px;
  font-size: 13px;
}
.actions {
  flex-wrap: wrap;
}
.actions a {
  color: var(--sea);
  text-align: left;
}
.actions button,
.actions a {
  white-space: normal;
}
.remove {
  color: var(--muted);
}
.remove:hover {
  background: #fff1f0;
  color: #972d22;
}
.privacy {
  align-items: flex-start;
  margin-top: 16px;
}
.privacy p {
  margin: 0;
}
label {
  display: block;
  font-weight: 550;
  margin-top: 14px;
}
select,
input {
  margin-top: 6px;
}
@media (max-width: 800px) {
  .columns {
    grid-template-columns: minmax(0, 1fr);
  }
  .title .secondary {
    padding: 10px;
  }
}
</style>
