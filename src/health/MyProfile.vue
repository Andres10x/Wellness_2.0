<script setup lang="ts">
import { paths } from "./paths";
import { ageLabel } from "./dates";
import { computed, ref } from "vue";
import { Capacitor } from "@capacitor/core";
import {
  Watch,
  Footprints,
  Moon,
  Pencil,
  Trash2,
  ChevronDown,
  FileUp,
  Plug,
} from "lucide-vue-next";
import { portrait, useHealth } from "./data";
import { email } from "./connections";
import { cloud } from "../cloud";
import Edit from "./Edit.vue";
import { localDay, mergeDays, parseCSV, readWeek, type Day } from "./habits";
const h = useHealth();
const me = computed(() => h.data.members.find((m) => m.id === "7")!);
const editing = ref(false);
function edit() {
  h.selected = "7";
  editing.value = true;
}
function close() {
  h.panel = false;
  editing.value = false;
}
const platform = Capacitor.getPlatform();
const service = platform === "ios" ? "Apple Health" : "Health Connect";
const history = computed(() => h.data.habits ?? []);
const date = ref(localDay()),
  steps = ref<number | "">(""),
  minutes = ref<number | "">("");
const preview = ref<Day[]>([]),
  error = ref(""),
  busy = ref(false);
const duration = (m?: number) =>
  m === undefined ? "—" : Math.floor(m / 60) + "h " + (m % 60) + "m";
const week = computed(() => {
  const start = new Date();
  start.setDate(start.getDate() - 6);
  return history.value.filter(
    (d) => d.date >= localDay(start) && d.date <= localDay(),
  );
});
function average(key: "steps" | "sleepMinutes") {
  const values = week.value.flatMap((d) => d[key] ?? []);
  return values.length
    ? Math.round(values.reduce((a, b) => a + b, 0) / values.length)
    : undefined;
}
async function review(load: () => Promise<Day[]>) {
  error.value = "";
  busy.value = true;
  try {
    const rows = await load();
    mergeDays(history.value, rows);
    preview.value = rows.sort((a, b) => b.date.localeCompare(a.date));
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Could not read data.";
  } finally {
    busy.value = false;
  }
}
function sync() {
  void review(async () =>
    readWeek((await import("@capgo/capacitor-health")).Health),
  );
}
function fileChanged(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file)
    void review(async () => {
      if (file.size > 65536) throw Error("Choose a CSV of 64 KB or less.");
      return parseCSV(await file.text());
    });
}
async function store(rows: Day[]) {
  error.value = "";
  try {
    const habits = mergeDays(history.value, rows);
    busy.value = true;
    if (await h.save({ ...h.data, habits })) {
      preview.value = [];
      steps.value = "";
      minutes.value = "";
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Save failed.";
  } finally {
    busy.value = false;
  }
}
function manual() {
  if (steps.value === "" && minutes.value === "") {
    error.value = "Enter steps or sleep minutes.";
    return;
  }
  if (
    history.value.some((d) => d.date === date.value) &&
    !confirm(
      "Replace the entered totals for this date? Blank fields keep existing values.",
    )
  )
    return;
  void store([
    {
      date: date.value,
      ...(steps.value !== "" && { steps: steps.value }),
      ...(minutes.value !== "" && { sleepMinutes: minutes.value }),
    },
  ]);
}
function remove(day: string) {
  if (confirm("Remove the saved totals for " + day + " from Kinwell?"))
    void h.save({
      ...h.data,
      habits: history.value.filter((d) => d.date !== day),
    });
}
</script>
<template>
  <section class="page mine">
    <h1>My profile</h1>
    <article>
      <div class="flex justify-between items-center gap-2 flex-wrap">
        <h2>Personal information</h2>
        <button class="secondary" aria-label="Edit profile" @click="edit">
          <Pencil />Edit profile
        </button>
      </div>
      <div class="identity">
        <img :src="portrait('7', me.avatar)" alt="" />
        <div class="min-w-0 wrap-anywhere">
          <strong>{{ me.name }}</strong>
          <p>{{ ageLabel(me) }} · {{ email }}</p>
          <p v-if="me.birthDate">Born {{ me.birthDate }}</p>
          <p v-if="me.deathDate">Died {{ me.deathDate }}</p>
        </div>
      </div>
      <button class="text-teal-800" @click="h.show('7')">
        View my medical history
      </button>
      <RouterLink class="secondary" :to="paths.recordConnections"
        ><Plug aria-hidden="true" />AI &amp; medical apps</RouterLink
      >
    </article>
    <article>
      <h2><Watch />Wearable connections</h2>
      <p>
        Apple Watch shares data through Apple Health. For an Oura Ring or
        another compatible tracker, enable steps and sleep sharing in its app
        with Apple Health or Android Health Connect.
      </p>
      <p>
        Use fictional data only. Saved totals are stored
        {{
          cloud ? "in your private account" : "in this browser on this device"
        }}.
      </p>
      <template v-if="platform !== 'web'">
        <p>
          Read the last seven days on request. Review totals before saving.
          Revoke access in your phone’s health settings.
        </p>
        <button
          class="primary"
          :disabled="busy || !!preview.length"
          @click="sync"
        >
          Connect and sync with {{ service }}
        </button>
      </template>
      <p v-else>
        Phone sync requires the native app. In this browser, import daily totals
        or enter them below.
      </p>
      <details v-if="!preview.length">
        <summary><FileUp />Import CSV<ChevronDown class="ml-auto" /></summary>
        <p>Use one row per date, up to 366 days. Leave missing values blank.</p>
        <a
          download="kinwell-habits.csv"
          href="data:text/csv;charset=utf-8,date%2Csteps%2CsleepMinutes%0A"
          >Download CSV template</a
        >
        <label
          >Daily totals CSV<input
            type="file"
            accept=".csv,text/csv"
            :disabled="busy"
            @change="fileChanged"
        /></label>
      </details>
      <div v-else>
        <h3>Review {{ preview.length }} day(s)</h3>
        <p>
          Matching totals will be replaced. Missing values keep existing totals.
        </p>
        <div class="max-h-48 overflow-auto">
          <div v-for="d in preview" :key="d.date" class="line">
            <span>{{ d.date }}</span><span>{{ d.steps ?? "—" }} steps</span
            ><span>{{ duration(d.sleepMinutes) }}</span>
          </div>
        </div>
        <div class="flex gap-2 mt-3">
          <button class="primary" :disabled="busy" @click="store(preview)">
            Save totals</button
          ><button :disabled="busy" @click="preview = []">Cancel</button>
        </div>
      </div>
      <details v-if="!preview.length">
        <summary>Enter daily totals<ChevronDown class="ml-auto" /></summary>
        <form @submit.prevent="manual">
          <label
            >Date<input type="date" required v-model="date" :max="localDay()"
          /></label>
          <label
            >Steps<input type="number" min="0" max="250000" v-model="steps"
          /></label>
          <label
            >Sleep (minutes)<input
              type="number"
              min="0"
              max="1440"
              v-model="minutes"
          /></label>
          <button class="primary" :disabled="busy">Save day</button>
        </form>
      </details>
      <p v-if="busy" role="status">Processing…</p>
      <p v-if="error" role="alert">{{ error }}</p>
    </article>
    <article>
      <h2>Fitness &amp; sleep</h2>
      <p>Last 7 days · Averages exclude missing readings.</p>
      <div class="grid grid-cols-2 gap-3">
        <div class="metric">
          <Footprints />Daily steps<strong>{{
            average("steps")?.toLocaleString("en-CA") ?? "—"
          }}</strong>
        </div>
        <div class="metric">
          <Moon />Sleep per night<strong>{{
            duration(average("sleepMinutes"))
          }}</strong>
        </div>
      </div>
      <p v-if="!history.length">
        No readings yet. Add a day to start your history.
      </p>
      <template v-else>
        <div class="line font-semibold">
          <span>Date</span><span>Steps</span><span>Sleep</span>
        </div>
        <div class="line" v-for="day in history" :key="day.date">
          <span>{{ day.date }}</span><span>{{
            day.steps?.toLocaleString("en-CA") ?? "—"
          }}</span
          ><span>{{ duration(day.sleepMinutes) }}</span>
          <button
            :disabled="busy || !!preview.length"
            :aria-label="'Remove ' + day.date"
            @click="remove(day.date)"
          >
            <Trash2 />
          </button></div
      ></template>
    </article>
    <Edit v-if="editing" edit @close="close" />
  </section>
</template>
<style scoped>
.mine {
  margin-block: 0;
  padding: clamp(12px, 3vw, 28px);
}
article {
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: clamp(13px, 3vw, 22px);
  margin-bottom: 16px;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
}
h2,
.metric {
  display: flex;
  align-items: center;
  gap: 9px;
}
h2,
strong {
  font-size: 18px;
  font-weight: 680;
}
p {
  line-height: 1.55;
  color: var(--muted);
}
.metric {
  background: #e6f7f4;
  color: #006761;
  padding: 14px;
  border-radius: 12px;
  flex-wrap: wrap;
  font-weight: 550;
}
.metric:last-child {
  background: #f0eeff;
  color: #544699;
}
.metric strong {
  width: 100%;
  font-size: 22px;
}
.line {
  display: grid;
  grid-template-columns: 1.2fr 1fr 1fr 36px;
  align-items: center;
  min-height: 40px;
  border-bottom: 1px solid var(--line);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
form {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 10px;
  padding-bottom: 12px;
}
label {
  flex: 1 1 140px;
  min-width: 0;
}
button:disabled {
  opacity: 0.5;
}
[role="alert"] {
  color: #9f253a;
}
</style>
