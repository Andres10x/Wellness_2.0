<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { onBeforeRouteLeave } from "vue-router";
import { Capacitor } from "@capacitor/core";
import {
  Bluetooth,
  Check,
  FileUp,
  Play,
  Square,
  Watch,
  X,
} from "lucide-vue-next";
import { useHealth } from "./data";
import { localDay } from "./dates";
import {
  activities,
  efforts,
  duration,
  reviewWorkouts,
  type Activity,
  type Workout,
} from "./workout";
import {
  csvHeader,
  parseWorkouts,
  readTcx,
  readWorkouts,
} from "./workoutImport";
import {
  accumulator,
  sensors,
  subscribe,
  type Sensor,
  type Reading,
} from "./fitnessBluetooth";

const props = defineProps<{
  mode: "devices" | "log" | "timer";
  suggestion?: {
    activity: Activity;
    title: string;
    work: string;
    minutes: number;
    edge: number;
  };
}>();
const emit = defineEmits(["close"]);
const h = useHealth();
const dialog = ref<HTMLDialogElement>();
const phase = ref<"devices" | "log" | "timer" | "review">(props.mode);
const platform = Capacitor.getPlatform();
const service = platform === "ios" ? "Apple Health" : "Health Connect";
const bluetooth =
  !!navigator.bluetooth?.requestDevice && window.isSecureContext;
const sensor = ref<Sensor>("Indoor bike");
const activity = ref<Activity>(props.suggestion?.activity ?? "Walking");
const now = new Date();
const end = ref(localDay(now) + "T" + now.toTimeString().slice(0, 5));
const minutes = ref<number | undefined>();
const km = ref<number | undefined>();
const bpm = ref<number | undefined>();
const effort = ref<Workout["effort"]>();
const file = ref<HTMLInputElement>();
const busy = ref(false),
  error = ref(""),
  notice = ref("");
const rows = ref<Workout[]>([]),
  chosen = ref<string[]>([]);
const saved = computed(() => h.data.fitness?.workouts ?? []);
const template =
  "data:text/csv;charset=utf-8," + encodeURIComponent(csvHeader + "\n");
const controller = new AbortController();
const suggestion = props.suggestion;
watch(
  error,
  (value) => {
    if (value)
      dialog.value
        ?.querySelector('[role="alert"]')
        ?.scrollIntoView({ block: "nearest" });
  },
  { flush: "post" },
);

function preview(incoming: Workout[]) {
  const { additions, skipped } = reviewWorkouts(saved.value, incoming);
  if (!additions.length)
    throw Error("These sessions already appear in your workout history.");
  rows.value = additions;
  chosen.value = additions.map((w) => w.start);
  if (skipped)
    notice.value = skipped + " duplicate or overlapping sessions skipped.";
  phase.value = "review";
}
async function add(incoming: Workout[]) {
  error.value = "";
  busy.value = true;
  try {
    const { all, additions } = reviewWorkouts(saved.value, incoming);
    if (!additions.length)
      throw Error("This workout overlaps a saved session.");
    if (
      await h.save({ ...h.data, fitness: { ...h.data.fitness, workouts: all } })
    )
      dialog.value?.close();
    else error.value = "Changes pending. Close this window and retry the save.";
  } catch (e) {
    error.value =
      e instanceof Error ? e.message : "Could not save the workout.";
  } finally {
    busy.value = false;
  }
}
function confirmRows() {
  const selected = rows.value.filter((w) => chosen.value.includes(w.start));
  if (rows.value.length === 1) selected[0].effort = effort.value;
  void add(selected);
}
function manual() {
  const seconds = Number(minutes.value) * 60;
  const finish = new Date(end.value).getTime();
  if (!Number.isFinite(finish) || !seconds) {
    error.value = "Enter a valid end time and duration.";
    return;
  }
  void add([
    {
      source: "Manual",
      activity: activity.value,
      seconds,
      start: new Date(finish - seconds * 1000).toISOString(),
      effort: effort.value,
      ...(typeof km.value === "number" && {
        metres: Math.round(km.value * 1000),
      }),
      ...(typeof bpm.value === "number" && { bpm: bpm.value }),
    },
  ]);
}
async function sync() {
  busy.value = true;
  error.value = "";
  let incoming: Workout[];
  try {
    const health = (await import("@capgo/capacitor-health")).Health;
    if (controller.signal.aborted) return;
    incoming = await readWorkouts(health, service);
  } catch {
    error.value =
      "No workouts imported. Check read permission, sync your wearable and look for completed sessions in the past 28 days.";
    return;
  } finally {
    busy.value = false;
  }
  if (!controller.signal.aborted) {
    try {
      preview(incoming);
    } catch (e) {
      error.value =
        e instanceof Error ? e.message : "Could not review workouts.";
    }
  }
}
async function uploaded() {
  const item = file.value?.files?.[0];
  if (!item || !file.value) return;
  file.value.value = "";
  busy.value = true;
  error.value = "";
  try {
    if (item.size > 5 * 1024 * 1024)
      throw Error("Choose a file of 5 MB or less.");
    const text = await item.text();
    if (controller.signal.aborted) return;
    preview(
      item.name.toLowerCase().endsWith(".tcx")
        ? readTcx(text)
        : parseWorkouts(text),
    );
  } catch (e) {
    error.value =
      e instanceof Error ? e.message : "Could not read the workout file.";
  } finally {
    busy.value = false;
  }
}

const started = ref(0),
  seconds = ref(0),
  last = ref<Reading>({});
let summary = accumulator();
let lastPacket = 0;
let ticker: number | undefined;
let pairing: AbortController | undefined;
const liveDevice = computed(
  () => props.mode === "devices" && phase.value === "timer",
);
const clock = computed(() =>
  [
    Math.floor(seconds.value / 3600),
    Math.floor(seconds.value / 60) % 60,
    seconds.value % 60,
  ]
    .map((t) => String(t).padStart(2, "0"))
    .join(":"),
);
const cue = computed(() => {
  const s = suggestion;
  if (!s) return "";
  if (seconds.value < s.edge * 60) return "Warm up with easy movement.";
  if (seconds.value < (s.minutes - s.edge) * 60) return s.work;
  return "Cool down with slow, comfortable movement.";
});
function shutdown() {
  clearInterval(ticker);
  pairing?.abort();
}
function finish(message = "") {
  const stop = Math.min(
    liveDevice.value ? lastPacket : Date.now(),
    started.value + (suggestion?.minutes ?? 1440) * 60000,
  );
  shutdown();
  if (!started.value || stop - started.value < 1000) {
    error.value =
      "No session saved. Record at least a second of activity with a signal.";
    if (liveDevice.value) phase.value = "devices";
    else dialog.value?.close();
    return;
  }
  notice.value = message;
  const workout: Workout = {
    activity: activity.value,
    start: new Date(started.value).toISOString(),
    source: liveDevice.value ? "Bluetooth" : "Timer",
    seconds: Math.floor((stop - started.value) / 1000),
    ...summary.summary(),
  };
  try {
    preview([workout]);
  } catch (e) {
    rows.value = [];
    phase.value = "review";
    error.value =
      e instanceof Error ? e.message : "Could not review this workout.";
  }
}
function tick() {
  if (!started.value) return;
  const elapsed = Date.now() - started.value;
  seconds.value = Math.floor(elapsed / 1000);
  if (liveDevice.value && Date.now() - lastPacket > 20000)
    finish("Signal lost. Recording ended at the last reading.");
  else if (suggestion && elapsed >= suggestion.minutes * 60000)
    finish("Planned time reached. Check the recorded duration before saving.");
  else if (elapsed >= 86400000) finish();
}
function start() {
  error.value = "";
  seconds.value = 0;
  started.value = Date.now();
  ticker = window.setInterval(tick, 1000);
}
async function connect() {
  error.value = "";
  notice.value = "";
  busy.value = true;
  started.value = lastPacket = seconds.value = 0;
  summary = accumulator();
  last.value = {};
  const source = sensor.value;
  if (source !== "Heart rate monitor")
    activity.value =
      source === "Rower"
        ? "Rowing"
        : source === "Indoor bike"
          ? "Cycling"
          : "Treadmill";
  const request = new AbortController();
  pairing = request;
  try {
    await subscribe(
      source,
      request.signal,
      (r) => {
        if (!started.value) start();
        lastPacket = Date.now();
        summary.add(r);
        last.value = r;
      },
      () => {
        phase.value = "timer";
        finish("Bluetooth disconnected. Recording ended at the last reading.");
      },
    );
    if (!request.signal.aborted) phase.value = "timer";
  } catch (e) {
    if (request.signal.aborted) return;
    shutdown();
    error.value =
      e instanceof DOMException && e.name === "NotFoundError"
        ? "No device selected."
        : "Connection failed. Check Bluetooth, the selected sensor type and whether another app is connected.";
  } finally {
    busy.value = false;
  }
}
function canLeave() {
  return (
    phase.value !== "timer" ||
    !started.value ||
    confirm("Discard this recording?")
  );
}
onBeforeRouteLeave(canLeave);
function close() {
  if (!canLeave()) return;
  shutdown();
  controller.abort();
  dialog.value?.close();
}
function warn(e: BeforeUnloadEvent) {
  if (phase.value === "timer" && started.value) {
    e.preventDefault();
    e.returnValue = true;
  }
}
onMounted(() => {
  dialog.value?.showModal();
  if (props.mode === "timer") start();
  window.addEventListener("beforeunload", warn);
});
onUnmounted(() => {
  controller.abort();
  shutdown();
  window.removeEventListener("beforeunload", warn);
});
</script>
<template>
  <dialog
    ref="dialog"
    aria-labelledby="workout-title"
    @cancel.prevent="close"
    @close="emit('close')"
  >
    <div class="top">
      <h2 id="workout-title">
        {{
          phase === "devices"
            ? "Connect devices"
            : phase === "log"
              ? "Log workout"
              : phase === "timer"
                ? (suggestion?.title ?? sensor)
                : "Review workouts"
        }}
      </h2>
      <button aria-label="Close dialog" @click="close"><X /></button>
    </div>
    <p>Use a test device and fictional workout data only.</p>
    <template v-if="phase === 'devices'">
      <h3><Watch />Apple Watch &amp; wearables</h3>
      <p>
        Sync your Apple Watch to Apple Health on iPhone. For a ring or tracker,
        share workouts from its companion app with Apple Health or Android
        Health Connect.
      </p>
      <template v-if="platform === 'ios' || platform === 'android'">
        <p>
          Read the last 28 days of completed workouts. Review before saving.
        </p>
        <button class="secondary" :disabled="busy" @click="sync">
          Read {{ service }} workouts
        </button>
      </template>
      <p v-else>
        Phone sync requires the Kinwell mobile app. On the web, import an export
        file below.
      </p>
      <h3><Bluetooth />Bluetooth equipment</h3>
      <p>
        Connect a Bluetooth FTMS bike, treadmill or rower, or a standard heart
        rate sensor. Read only. Start and stop the machine yourself.
      </p>
      <template v-if="bluetooth">
        <label
          >Sensor type<select v-model="sensor" :disabled="busy">
            <option v-for="(_, key) in sensors" :key="key">{{ key }}</option>
          </select></label
        >
        <label v-if="sensor === 'Heart rate monitor'"
          >Activity<select v-model="activity" :disabled="busy">
            <option v-for="a in activities" :key="a">{{ a }}</option>
          </select></label
        >
        <button class="secondary" :disabled="busy" @click="connect">
          Connect &amp; record
        </button>
      </template>
      <p v-else>
        Web Bluetooth is unavailable here. Try a supported Chrome browser on
        Android or desktop over HTTPS.
      </p>
      <h3><FileUp />Import workouts</h3>
      <p>
        Choose a TCX activity export or a CSV using our template, up to 5 MB.
        Only summaries are kept.
      </p>
      <input
        ref="file"
        hidden
        type="file"
        aria-label="Workout file"
        accept=".tcx,.csv"
        @change="uploaded"
      />
      <div class="pair">
        <button class="secondary" :disabled="busy" @click="file?.click()">
          Choose file
        </button>
        <a :href="template" download="kinwell-workouts.csv">CSV template</a>
      </div>
      <p>
        Use local start times such as 2026-01-02T09:30 and whole minutes.
        Distance in km and average bpm are optional. Activities include
        {{ activities.join(", ") }}.
      </p>
      <p v-if="busy" role="status">Waiting for device or file…</p>
    </template>
    <template v-else-if="phase === 'timer'">
      <div class="timer">{{ clock }}</div>
      <div v-if="liveDevice">
        <p v-if="!started" role="status">
          Connected. Start moving to receive the first reading.
        </p>
        <div class="readings" v-else>
          <b v-if="last.speed != null">{{ last.speed }} km/h</b>
          <b v-if="last.cadence != null"
            >{{ last.cadence }}
            {{ sensor === "Rower" ? "strokes/min" : "rpm" }}</b
          >
          <b v-if="last.bpm">{{ last.bpm }} bpm</b>
          <b v-if="last.watts != null">{{ last.watts }} W</b>
          <b v-if="last.distance != null"
            >{{ summary.summary().metres ?? 0 }} m</b
          >
        </div>
        <p>
          Keep this page open and your screen awake. Ending recording does not
          stop the machine.
        </p>
      </div>
      <p v-else class="cue" role="status">{{ cue }}</p>
      <button class="primary" :disabled="seconds < 1" @click="finish()">
        <Square />End recording
      </button>
    </template>
    <form v-else @submit.prevent="phase === 'log' ? manual() : confirmRows()">
      <template v-if="phase === 'log'">
        <label
          >Activity<select v-model="activity">
            <option v-for="a in activities" :key="a">{{ a }}</option>
          </select></label
        >
        <label
          >Finished at<input type="datetime-local" v-model="end" required
        /></label>
        <label
          >Duration in minutes<input
            type="number"
            min="1"
            max="1440"
            v-model.number="minutes"
            required
        /></label>
        <div class="pair">
          <label
            >Distance (km)<input
              type="number"
              min="0"
              max="1000"
              step="0.001"
              placeholder="Optional"
              v-model.number="km"
          /></label>
          <label
            >Average bpm<input
              type="number"
              min="20"
              max="250"
              placeholder="Optional"
              v-model.number="bpm"
          /></label>
        </div>
      </template>
      <template v-else>
        <p v-if="notice" role="status">{{ notice }}</p>
        <label class="choice" v-for="w in rows" :key="w.start">
          <input
            v-if="rows.length > 1"
            type="checkbox"
            v-model="chosen"
            :value="w.start"
          />
          <span
            ><b>{{ w.activity }} · {{ duration(w.seconds) }}</b>
            <p>{{ w.source }} · {{ new Date(w.start).toLocaleString() }}</p>
            <p v-if="w.metres || w.bpm || w.watts">
              {{
                [
                  w.metres && w.metres + " m",
                  w.bpm && w.bpm + " bpm",
                  w.watts && w.watts + " W",
                ]
                  .filter(Boolean)
                  .join(" · ")
              }}
            </p>
          </span>
        </label>
      </template>
      <label v-if="phase === 'log' || rows.length === 1"
        >How did it feel?
        <select v-model="effort">
          <option :value="undefined">Not rated</option>
          <option v-for="item in efforts" :key="item">{{ item }}</option>
        </select>
      </label>
      <p>
        Only your account stores these summaries. Linked relatives cannot see
        them. Demo data stays in this browser.
      </p>
      <button
        class="primary"
        :disabled="busy || (phase === 'review' && !chosen.length)"
      >
        <Check />{{
          chosen.length > 1
            ? "Save " + chosen.length + " workouts"
            : "Save workout"
        }}
      </button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
  </dialog>
</template>
<style scoped>
dialog {
  width: min(94vw, 490px);
  padding-top: 0;
  padding-inline: 22px;
}
.top,
.pair,
.readings,
h3 {
  display: flex;
  align-items: center;
  gap: 10px;
}
.top {
  position: sticky;
  top: 0;
  background: white;
  justify-content: space-between;
  padding: 18px 0 6px;
  z-index: 1;
}
.pair > * {
  flex: 1;
  min-width: 0;
}
.pair label {
  margin-block: 0;
}
label:not(.choice) {
  display: block;
  font-weight: 550;
  margin-top: 14px;
}
select,
input {
  margin-top: 5px;
  max-width: 100%;
  min-width: 0;
}
.choice {
  border-bottom: 1px solid var(--line);
  padding: 10px 0;
}
.choice input {
  flex: none;
}
h3 svg,
.readings,
.timer {
  color: var(--sea);
}
h3 {
  margin: 20px 0 5px;
}
.secondary,
.primary {
  width: 100%;
  margin-top: 12px;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
.timer {
  font-variant-numeric: tabular-nums;
  font-size: clamp(32px, 9vw, 46px);
  text-align: center;
  font-weight: 700;
  margin: 26px 0;
}
.readings {
  flex-wrap: wrap;
  justify-content: center;
  font-size: 17px;
  margin: 14px 0;
}
.cue {
  color: inherit;
  font-size: 16px;
}
[role="alert"] {
  margin-top: 12px;
}
</style>
