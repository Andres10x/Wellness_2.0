<script setup lang="ts">
import { paths } from "./paths";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import {
  ArrowLeft,
  Bot,
  Clipboard,
  KeyRound,
  LockKeyhole,
  Plus,
  Stethoscope,
} from "lucide-vue-next";
import { cloud } from "../cloud";
import { useHealth } from "./data";
import apiDescription from "./record-api.json";
import {
  digest,
  issueToken,
  recordFingerprint,
  type Channel,
} from "../../supabase/functions/_shared/credentials";

type Grant = {
  id: string;
  label: string;
  channel: Channel;
  include_notes: boolean;
  hours: number;
  created_at: string;
  last_used_at: string | null;
  record_count: number;
};
const fields =
  "id,label,channel,include_notes,hours,created_at,last_used_at,record_count";
const h = useHealth();
const entries = computed(
  () =>
    h.data.members.find((m) => m.id === "7" && m.role === "You")?.entries ?? [],
);
const grants = ref<Grant[]>([]);
const ready = ref(false),
  busy = ref(false),
  error = ref(""),
  creating = ref(false);
const channel = ref<Channel>("mcp"),
  label = ref(""),
  hours = ref(1),
  notes = ref(false),
  consent = ref(false);
const selected = ref<number[]>([]);
const issued = ref<{ id: string; token: string; channel: Channel }>();
const show = ref(false),
  copied = ref(""),
  page = ref<HTMLElement>();
const base = cloud
  ? new URL("/functions/v1/kinwell-connect", import.meta.env.VITE_SUPABASE_URL)
      .href
  : "";
const skillUrl = import.meta.env.BASE_URL + "kinwell-medical/SKILL.md";
const apiUrl =
  "data:application/json;charset=utf-8," +
  encodeURIComponent(
    JSON.stringify({ ...apiDescription, servers: [{ url: base }] }, null, 2),
  );
const endpoints = computed(() =>
  issued.value?.channel === "mcp"
    ? [{ label: "Streamable HTTP MCP URL", url: base + "/mcp" }]
    : [
        { label: "FHIR R4 bundle", url: base + "/v1/fhir" },
        { label: "JSON records", url: base + "/v1/records" },
      ],
);
const expires = (g: Grant) =>
  new Date(Date.parse(g.created_at) + g.hours * 3600000);
const now = ref(Date.now());
let clock: number, hide: number;
const scrollTop = () => page.value?.scrollTo({ top: 0 });

function forget() {
  clearTimeout(hide);
  issued.value = undefined;
  show.value = false;
  copied.value = "";
}
function start() {
  forget();
  channel.value = "mcp";
  label.value = "";
  hours.value = 1;
  notes.value = false;
  selected.value = [];
  consent.value = false;
  error.value = "";
  creating.value = true;
  scrollTop();
}
watch([channel, label, hours, notes, selected], () => {
  consent.value = false;
});
watch(entries, () => {
  selected.value = [];
  consent.value = false;
});
onMounted(() => {
  clock = window.setInterval(() => (now.value = Date.now()), 30000);
  void refresh();
});
onUnmounted(() => {
  clearInterval(clock);
  forget();
});
async function refresh() {
  if (!cloud || busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    const { data } = await cloud
      .from("kin_record_grants")
      .select(fields)
      .order("created_at", { ascending: false })
      .throwOnError();
    grants.value = data ?? [];
    ready.value = true;
  } catch {
    error.value = "Couldn’t load connections. Check your connection and retry.";
  } finally {
    busy.value = false;
  }
}

async function issue() {
  if (
    !cloud ||
    !ready.value ||
    busy.value ||
    !consent.value ||
    h.pending ||
    !label.value.trim() ||
    !selected.value.length ||
    selected.value.length > 50
  )
    return;
  busy.value = true;
  error.value = "";
  try {
    const token = issueToken(channel.value);
    const records = entries.value;
    const selections = await Promise.all(
      selected.value.map((i) => recordFingerprint(records[i], i, notes.value)),
    );
    const key_hash = await digest(token);
    if (!consent.value || records !== entries.value) throw Error();
    const { data } = await cloud
      .from("kin_record_grants")
      .insert({
        label: label.value.trim(),
        channel: channel.value,
        hours: hours.value,
        include_notes: notes.value,
        selections,
        key_hash,
      })
      .select(fields)
      .single()
      .throwOnError();
    if (!data) throw Error();
    grants.value.unshift(data);
    issued.value = { token, id: data.id, channel: data.channel };
    hide = window.setTimeout(forget, 300000);
    creating.value = false;
    consent.value = false;
    selected.value = [];
  } catch {
    error.value =
      "Couldn’t confirm the connection. Refresh and check the list before trying again.";
    ready.value = false;
    creating.value = false;
  } finally {
    busy.value = false;
    scrollTop();
  }
}

async function revoke(grant: Grant) {
  if (
    !cloud ||
    busy.value ||
    !confirm(
      "Revoke access for " +
        grant.label +
        "? This token will stop working immediately.",
    )
  )
    return;
  busy.value = true;
  error.value = "";
  try {
    await cloud
      .from("kin_record_grants")
      .delete()
      .eq("id", grant.id)
      .select("id")
      .single()
      .throwOnError();
    if (issued.value?.id === grant.id) forget();
    grants.value = grants.value.filter((g) => g.id !== grant.id);
  } catch {
    error.value =
      "Couldn’t confirm revocation. Refresh the list and try again.";
    scrollTop();
  } finally {
    busy.value = false;
  }
}
async function copy(value: string, what: string) {
  try {
    await navigator.clipboard.writeText(value);
    copied.value = what + " copied.";
  } catch {
    copied.value = "Select the text and copy it manually.";
  }
}
</script>

<template>
  <section ref="page" class="page integrations">
    <RouterLink class="back" :to="paths.records"
      ><ArrowLeft />Health records</RouterLink
    >
    <h1>AI &amp; medical apps</h1>
    <p>
      Give an app temporary, read-only access to records you select from your
      own profile. Family profiles and attachments stay private.
    </p>
    <div class="modes">
      <div>
        <Bot /><b>AI assistant · MCP</b>
        <p>
          Explain terms, understand notes and prepare questions for a clinician.
        </p>
        <a :href="skillUrl" download="SKILL.md">Download medical skill</a>
      </div>
      <div>
        <Stethoscope /><b>Medical app · API</b>
        <p>Read selected entries as a FHIR R4 bundle or JSON.</p>
        <a v-if="cloud" :href="apiUrl" download="kinwell-openapi.json"
          >Download OpenAPI file</a
        >
      </div>
    </div>
    <p v-if="!cloud" class="info">
      Connections require a verified Kinwell account. The local demo cannot
      issue access tokens.
    </p>
    <template v-else>
      <p v-if="error" role="alert">{{ error }}</p>
      <article v-if="issued" class="credential">
        <h2><KeyRound />Set up your connection</h2>
        <p v-if="issued.channel === 'mcp'">
          Add this URL as a remote MCP server in your AI app. Choose bearer
          token authentication. Clients that require OAuth alone are not
          supported.
        </p>
        <p v-else>
          Use GET with an Authorization header containing <code>Bearer</code>, a
          space and the token.
        </p>
        <div v-for="endpoint in endpoints" :key="endpoint.url" class="endpoint">
          <b>{{ endpoint.label }}</b>
          <div class="line">
            <code>{{ endpoint.url }}</code>
            <button
              class="secondary"
              :aria-label="'Copy ' + endpoint.label"
              @click="copy(endpoint.url, 'URL')"
            >
              <Clipboard />
            </button>
          </div>
        </div>
        <b>One-time token display</b>
        <p>
          Copy within five minutes. Store it in the app’s secret settings. Never
          paste it in a chat or URL.
        </p>
        <div class="line">
          <input
            readonly
            :type="show ? 'text' : 'password'"
            :value="issued.token"
            aria-label="Access token"
            autocomplete="off"
          />
          <button @click="show = !show">{{ show ? "Hide" : "Show" }}</button>
          <button
            class="secondary"
            aria-label="Copy token"
            @click="copy(issued.token, 'Token')"
          >
            <Clipboard />Copy
          </button>
        </div>
        <p role="status">{{ copied }}</p>
        <button class="primary" @click="forget">Done</button>
      </article>
      <form v-else-if="creating" @submit.prevent="issue">
        <h2>New connection</h2>
        <fieldset :disabled="busy" class="inputs">
          <label
            >Connect to<select v-model="channel">
              <option value="mcp">AI assistant · MCP</option>
              <option value="api">Medical app · API</option>
            </select></label
          >
          <label
            >Expires after<select v-model="hours">
              <option :value="1">1 hour</option>
              <option :value="24">24 hours</option>
              <option :value="168">7 days</option>
            </select></label
          >
          <label class="wide"
            >Connection name<input
              v-model="label"
              required
              maxlength="60"
              placeholder="Name of the receiving app"
              autocomplete="off"
          /></label>
        </fieldset>
        <b>My records · {{ selected.length }} selected</b>
        <p>
          Share titles, categories and procedure dates. Select up to 50 records.
        </p>
        <label class="choice"
          ><input type="checkbox" v-model="notes" :disabled="busy" />Also share
          notes on the selected records</label
        >
        <fieldset class="items" :disabled="busy" aria-label="Select my records">
          <label class="choice" v-for="(e, i) in entries" :key="i">
            <input
              type="checkbox"
              v-model="selected"
              :value="i"
              :disabled="selected.length >= 50 && !selected.includes(i)"
            />
            <span
              ><b>{{ e.name }}</b> · {{ e.group }} {{ e.procedureDate
              }}<span v-if="notes && e.detail" class="note">{{
                e.detail
              }}</span></span
            >
          </label>
        </fieldset>
        <p class="info">
          <LockKeyhole />Use fictional information only. Anyone with the token
          can read these records. Review titles and notes for private details.
          The receiving app may keep copies after access ends.
        </p>
        <label class="choice"
          ><input
            type="checkbox"
            required
            v-model="consent"
            :disabled="busy || !selected.length"
          />I authorise this app to read the selected records.</label
        >
        <div class="line">
          <button
            class="primary"
            :disabled="
              busy || !consent || !selected.length || !label.trim() || h.pending
            "
          >
            Create token
          </button>
          <button type="button" :disabled="busy" @click="creating = false">
            Cancel
          </button>
        </div>
      </form>
      <div class="line manage">
        <h2>My connections</h2>
        <button :disabled="busy" @click="refresh">Refresh</button>
      </div>
      <p v-if="!ready && busy" role="status">Loading connections…</p>
      <template v-if="ready">
        <p v-if="!entries.length">
          Add a record to your own profile before connecting an app.
        </p>
        <button
          v-else-if="!creating && !issued"
          class="primary"
          :disabled="busy || h.pending"
          @click="start"
        >
          <Plus />New connection
        </button>
        <p v-if="!grants.length">No connections yet.</p>
        <article v-for="grant in grants" :key="grant.id" class="line grant">
          <div>
            <b>{{ grant.label }} · {{ grant.channel.toUpperCase() }}</b>
            <p>
              {{ grant.record_count }} selected ·
              {{ grant.include_notes ? "Notes included" : "No notes" }}
            </p>
            <p>
              {{ expires(grant).getTime() <= now ? "Expired" : "Expires" }}
              {{ expires(grant).toLocaleString() }}
            </p>
            <p>
              {{
                grant.last_used_at
                  ? "Last request " +
                    new Date(grant.last_used_at).toLocaleString()
                  : "No requests yet"
              }}
            </p>
          </div>
          <button class="revoke" :disabled="busy" @click="revoke(grant)">
            Revoke
          </button>
        </article>
        <p v-if="grants.length">
          If a selected record changes or moves in the list, access may stop.
          Revoke the old token and create a new one.
        </p>
      </template>
    </template>
  </section>
</template>
<style scoped>
.integrations {
  margin-block: 0;
  overflow-wrap: anywhere;
}
.back {
  width: fit-content;
  color: var(--sea);
  padding: 4px 0;
  margin-bottom: 16px;
}
.integrations h1 {
  margin-bottom: 8px;
}
p {
  font-size: 14px;
  line-height: 1.5;
}
article,
form,
.modes > div {
  border-radius: 14px;
  border: 1px solid var(--line);
  padding: 18px;
  margin-top: 16px;
}
.line,
h2,
.info {
  display: flex;
  align-items: center;
  gap: 10px;
}
.modes,
.inputs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.modes {
  margin-bottom: 18px;
}
.modes > div {
  background: #f5fafb;
}
.modes a {
  display: inline-block;
  margin-top: 8px;
  color: var(--sea);
  font-size: 14px;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.modes svg {
  vertical-align: middle;
  display: inline;
  margin-right: 6px;
  color: var(--sea);
}
.manage,
.grant {
  justify-content: space-between;
}
.manage {
  margin: 22px 0 10px;
}
.inputs {
  max-height: none;
  border: none;
  overflow: visible;
}
.inputs label {
  margin: 0;
  min-width: 0;
}
.wide {
  grid-column: 1/-1;
}
.items {
  border-block: 1px solid var(--line);
  max-height: 245px;
  padding: 0 6px;
}
.items label,
.choice {
  align-items: flex-start;
  line-height: 1.45;
  gap: 10px;
}
.choice input {
  flex: none;
  margin-top: 2px;
}
.note {
  display: block;
  color: var(--muted);
  font-size: 13px;
}
.info {
  align-items: flex-start;
  background: #eef5fa;
  border-radius: 10px;
  padding: 12px;
  font-size: 13px;
  color: #38516a;
}
.info svg {
  margin-top: 2px;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
.revoke {
  color: #9f253a;
}
.credential {
  border-color: #b5e1db;
}
.credential .line {
  margin: 8px 0;
}
.credential input,
.grant > div,
code {
  min-width: 0;
}
.endpoint {
  margin-block: 16px;
}
code {
  font-size: 13px;
  user-select: all;
}
@media (max-width: 560px) {
  .modes,
  .inputs {
    grid-template-columns: 1fr;
  }
  .modes > div + div {
    margin-top: 0;
  }
  article,
  form,
  .modes > div {
    padding: 12px;
  }
  .credential .secondary {
    padding: 10px;
  }
}
</style>
