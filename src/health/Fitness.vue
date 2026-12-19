<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import {
  Activity,
  Bike,
  Bluetooth,
  ChevronDown,
  Clock3,
  Dumbbell,
  Footprints,
  Moon,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Target as Aim,
  Trash2,
  Watch,
  X,
} from "lucide-vue-next";
import { useHealth } from "./data";
import { ageOf } from "./dates";
import { paths } from "./paths";
import { goals, efforts, duration, type Target, type Workout } from "./workout";
import { coach, pickOnDevice, progress } from "./fitnessCoach";
import { deviceAvailability } from "./deviceModel";
import WorkoutCapture from "./WorkoutCapture.vue";

const h = useHealth();
const capture = ref<"log" | "devices" | "timer">();
const goalDialog = ref<HTMLDialogElement>();
const workouts = computed(() => h.data.fitness?.workouts ?? []);
const target = computed(() => h.data.fitness?.target);
const draft = ref<Target>({ goal: goals[0], sessions: 3, minutes: 20 });
const time = ref(new Date());
function closeCapture() {
  capture.value = undefined;
  time.value = new Date();
}
const stats = computed(() =>
  progress(workouts.value, h.data.habits ?? [], time.value),
);
const max = computed(() =>
  Math.max(600, ...stats.value.days.map((d) => d.seconds)),
);
const show = ref(5);
const adult = computed(() => {
  const users = h.data.members.filter((m) => m.id === "7");
  return (
    users.length === 1 &&
    users[0].role === "You" &&
    users[0].lifeStatus !== "Deceased" &&
    (ageOf(users[0]) ?? 0) >= 18
  );
});
function editGoal() {
  if (target.value) draft.value = { ...target.value };
  goalDialog.value?.showModal();
}
function store(rows: Workout[], goal = target.value) {
  time.value = new Date();
  void h.save({ ...h.data, fitness: { target: goal, workouts: rows } });
}
function saveGoal() {
  store(workouts.value, draft.value);
  goalDialog.value?.close();
}
function remove(w: Workout) {
  if (
    confirm(
      "Remove this workout from Kinwell? Your device will keep its original record.",
    )
  )
    store(workouts.value.filter((item) => item.start !== w.start));
}
function rate(w: Workout, event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  const effort = efforts.find((e) => e === value);
  store(
    workouts.value.map((item) =>
      item.start === w.start ? { ...item, effort } : item,
    ),
  );
}
const advice = computed(() =>
  adult.value && target.value ? coach(target.value, stats.value) : undefined,
);
const aiIndex = ref<number>();
const alternative = ref(0);
const selected = computed(
  () => advice.value?.choices[aiIndex.value ?? alternative.value],
);
function nextOption() {
  if (!advice.value) return;
  alternative.value =
    ((aiIndex.value ?? alternative.value) + 1) % advice.value.choices.length;
  aiIndex.value = undefined;
  message.value = "";
}
const availability =
  ref<Awaited<ReturnType<typeof deviceAvailability>>>("unavailable");
const pending = ref(false),
  message = ref("");
let request: AbortController | undefined;
let timer: number;
function cancel() {
  request?.abort();
  request = undefined;
  pending.value = false;
}
watch(
  advice,
  () => {
    cancel();
    aiIndex.value = undefined;
    alternative.value = 0;
    message.value = "";
  },
  { flush: "sync" },
);
onMounted(async () => {
  timer = window.setInterval(() => {
    const current = new Date();
    if (current.toDateString() !== time.value.toDateString())
      time.value = current;
  }, 60000);
  availability.value = await deviceAvailability();
});
onUnmounted(() => {
  clearInterval(timer);
  cancel();
});
async function personalise() {
  if (!target.value || !advice.value || pending.value) return;
  const control = new AbortController();
  request = control;
  pending.value = true;
  message.value = "";
  aiIndex.value = undefined;
  try {
    const signal = AbortSignal.any([
      control.signal,
      AbortSignal.timeout(availability.value === "available" ? 30000 : 300000),
    ]);
    const choice = await pickOnDevice(target.value, stats.value, signal);
    if (control.signal.aborted) return;
    if (choice === undefined) throw Error();
    aiIndex.value = choice;
    availability.value = "available";
  } catch {
    if (!control.signal.aborted)
      message.value =
        "AI couldn’t select a session. Your built-in suggestion is still available.";
  } finally {
    if (request === control) pending.value = false;
  }
}
</script>
<template>
  <section class="page fitness">
    <div class="bar heading">
      <div>
        <h1>Fitness</h1>
        <p>Track workouts and plan your next session.</p>
      </div>
      <div class="actions">
        <button class="secondary" @click="capture = 'devices'">
          <Bluetooth />Connect devices
        </button>
        <button class="primary" @click="capture = 'log'">
          <Plus />Log workout
        </button>
      </div>
    </div>
    <div class="overview">
      <section class="panel summary">
        <div class="bar">
          <h2>Last 7 days</h2>
          <button class="goal" @click="editGoal">
            <Aim />{{ target ? "Edit goal" : "Set goal" }}
          </button>
        </div>
        <div class="numbers">
          <div>
            <span>Workouts</span
            ><b
              >{{ stats.week.length
              }}<small v-if="target"> / {{ target.sessions }}</small></b
            >
          </div>
          <div>
            <span>Active time</span
            ><b>{{ stats.seconds ? duration(stats.seconds) : "0 min" }}</b>
          </div>
          <div>
            <span>Distance</span
            ><b>{{
              stats.metres
                ? (stats.metres / 1000).toLocaleString("en-CA", {
                    maximumFractionDigits: 2,
                  }) + " km"
                : "—"
            }}</b>
          </div>
        </div>
        <div class="graph" role="list" aria-label="Daily workout minutes">
          <div
            v-for="day in stats.days"
            :key="day.day"
            role="listitem"
            :aria-label="day.day + ' · ' + duration(day.seconds)"
            :title="day.day + ' · ' + duration(day.seconds)"
          >
            <small>{{
              day.seconds ? Math.round(day.seconds / 60) || "<1" : "–"
            }}</small>
            <div class="track">
              <div :style="{ height: (100 * day.seconds) / max + '%' }" />
            </div>
            <span>{{
              new Date(day.day).toLocaleDateString("en-CA", {
                weekday: "short",
                timeZone: "UTC",
              })
            }}</span>
          </div>
        </div>
        <p class="caption">
          {{
            stats.week.length
              ? "Workout minutes by day"
              : "Log a workout or import one to start tracking."
          }}
        </p>
      </section>
      <section class="panel coach">
        <svg class="hills" viewBox="0 0 320 130" aria-hidden="true" fill="none">
          <circle cx="226" cy="42" r="29" fill="#ffcf80" />
          <path
            d="M0 130L97 83 131 93 186 44 248 82 297 55 320 71V130Z"
            fill="#9dd6c7"
          />
          <path d="M64 130L131 100 168 107 265 51 320 86V130Z" fill="#51b8a4" />
          <path d="M115 130Q170 99 216 99Q269 103 320 79V130" fill="#168f82" />
          <path
            d="M270 93Q239 95 246 104T188 130H222Q269 117 255 105T270 93"
            fill="#fef1ce"
          />
          <g stroke="#155968" stroke-width="4" stroke-linecap="round">
            <path
              d="M288 114v-35m0 10-7 10m7-10 7 10M310 108V58m0 8-10 15m10-15 10 15m-10-2-12 16m12-16 11 14"
            />
          </g>
        </svg>
        <div class="eyebrow">
          <Sparkles />{{
            aiIndex !== undefined
              ? "On-device AI pick"
              : advice?.learned
                ? "Based on your ratings"
                : "Workout coach"
          }}
        </div>
        <template v-if="!adult"
          ><h2>Adult workouts</h2>
          <p>
            Suggestions require an adult profile with a recorded age or date of
            birth.
          </p></template
        >
        <template v-else-if="!target"
          ><h2>What’s your goal?</h2>
          <p>
            Build strength, improve endurance or mobility, or make movement a
            regular habit. Choose how often and how long you want to train.
          </p>
          <button class="primary" @click="editGoal">
            <Aim />Choose my goal
          </button>
        </template>
        <template v-else-if="selected && advice">
          <div class="bar pick">
            <h2>{{ selected.title }}</h2>
            <button
              class="goal"
              v-if="advice.choices.length > 1"
              :disabled="pending"
              @click="nextOption"
            >
              Next option
            </button>
          </div>
          <div class="meta">
            <Clock3 />{{ selected.minutes }} min · {{ target.goal }}
          </div>
          <p>{{ advice.reason }}</p>
          <details>
            <summary>Session steps<ChevronDown /></summary>
            <p>
              <b>{{ selected.edge }} min</b> · Warm up with easy movement.
            </p>
            <p>
              <b>{{ selected.main }} min</b> · {{ selected.work }}
            </p>
            <p>
              <b>{{ selected.edge }} min</b> · Cool down gradually.
            </p>
          </details>
          <div class="actions">
            <button
              class="primary"
              @click="capture = 'timer'"
              :disabled="pending"
            >
              <Play />Start workout
            </button>
            <template
              v-if="
                !advice.recovery &&
                stats.recent.length &&
                availability !== 'unavailable'
              "
            >
              <button v-if="pending" @click="cancel">Cancel AI</button>
              <button v-else class="use-ai" @click="personalise">
                <Sparkles />{{
                  availability === "available"
                    ? "Use on-device AI"
                    : "Download & use AI"
                }}
              </button>
            </template>
          </div>
          <p v-if="pending || message" role="status">
            {{ pending ? "Choosing a session on this device…" : message }}
          </p>
        </template>
      </section>
    </div>
    <div class="panels">
      <section class="panel history">
        <div class="bar">
          <h2>Workout history</h2>
          <span>{{ workouts.length }} saved</span>
        </div>
        <div v-if="!workouts.length" class="empty">
          <Dumbbell /><b>No workouts yet</b>
          <p>
            Use a wearable, connect gym equipment or add a session yourself.
          </p>
        </div>
        <div
          class="session"
          v-for="w in workouts.slice(0, show)"
          :key="w.start"
        >
          <component
            :is="
              w.activity === 'Cycling'
                ? Bike
                : w.activity === 'Walking'
                  ? Footprints
                  : w.activity === 'Strength'
                    ? Dumbbell
                    : Activity
            "
          />
          <div>
            <b>{{ w.activity }} · {{ duration(w.seconds) }}</b>
            <p>
              {{
                new Date(w.start).toLocaleString("en-CA", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })
              }}
              · {{ w.source }}
            </p>
            <p v-if="w.metres || w.bpm || w.watts">
              {{
                [
                  w.metres && w.metres + " m",
                  w.bpm && w.bpm + " bpm avg",
                  w.watts && w.watts + " W avg",
                ]
                  .filter(Boolean)
                  .join(" · ")
              }}
            </p>
          </div>
          <select
            :aria-label="'Rate ' + w.activity + ' effort'"
            :value="w.effort ?? ''"
            @change="rate(w, $event)"
          >
            <option value="">Rate effort</option>
            <option v-for="item in efforts" :key="item">{{ item }}</option>
          </select>
          <button
            :aria-label="'Remove ' + w.activity + ' workout'"
            @click="remove(w)"
          >
            <Trash2 />
          </button>
        </div>
        <button class="goal" v-if="workouts.length > show" @click="show += 10">
          Show more
        </button>
      </section>
      <section class="panel readings">
        <div class="bar">
          <h2>Wearable data</h2>
          <Watch />
        </div>
        <p>Today’s saved readings</p>
        <div class="metric">
          <Footprints />Steps<b>{{
            stats.steps?.toLocaleString("en-CA") ?? "—"
          }}</b>
        </div>
        <div class="metric">
          <Moon />Sleep<b>{{
            stats.latestSleep == null ? "—" : duration(stats.latestSleep * 60)
          }}</b>
        </div>
        <RouterLink :to="paths.profile"
          >Manage steps &amp; sleep <Pencil
        /></RouterLink>
      </section>
    </div>
    <details class="how">
      <summary>How coaching works<ChevronDown /></summary>
      <p>
        The built-in coach uses your goal and up to 28 days of workouts. After
        three effort ratings, it compares similar sessions to help rank options.
        A hard workout or a shorter night than usual can prompt recovery.
      </p>
      <p>
        Optional on-device AI picks a listed session using your goal and recent
        workout summaries only. It never receives your medical records. A model
        download may be required.
        {{
          availability === "unavailable"
            ? "This browser does not offer on-device AI."
            : "Log a recent workout to use AI. Recovery advice takes priority."
        }}
      </p>
    </details>
    <p>
      General fitness ideas for adults. Follow any exercise restrictions from
      your care team. Stop if you feel pain, dizziness or unusual shortness of
      breath. Use fictional test data only.
    </p>
    <dialog ref="goalDialog" aria-labelledby="goal-title">
      <form @submit.prevent="saveGoal">
        <div class="bar">
          <h2 id="goal-title">Training goal</h2>
          <button
            type="button"
            aria-label="Close dialog"
            @click="goalDialog?.close()"
          >
            <X />
          </button>
        </div>
        <label
          >My goal<select v-model="draft.goal">
            <option v-for="goal in goals" :key="goal">{{ goal }}</option>
          </select></label
        >
        <label
          >Workouts per week<input
            type="number"
            min="1"
            max="7"
            required
            v-model.number="draft.sessions"
        /></label>
        <label
          >Time available per workout<select v-model="draft.minutes">
            <option
              v-for="n in [10, 15, 20, 25, 30, 45, 60]"
              :key="n"
              :value="n"
            >
              {{ n }} minutes
            </option>
          </select></label
        >
        <p>The coach may suggest a shorter session based on recent activity.</p>
        <button class="primary">Save goal</button>
      </form>
    </dialog>
    <WorkoutCapture
      v-if="capture"
      :mode="capture"
      :suggestion="capture === 'timer' ? selected : undefined"
      @close="closeCapture"
    />
  </section>
</template>
<style scoped>
.fitness {
  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
  padding-block: 32px;
}
.heading {
  margin-bottom: 22px;
  flex-wrap: wrap;
}
.heading h1 {
  margin: 0;
}
.bar,
.actions,
.meta,
.eyebrow,
.session,
.metric {
  display: flex;
  align-items: center;
  gap: 10px;
}
.bar {
  justify-content: space-between;
}
.actions {
  flex-wrap: wrap;
}
.overview,
.panels {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 18px;
  margin-bottom: 18px;
}
.panels {
  grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr);
  align-items: start;
}
.panel {
  border: 1px solid var(--line);
  border-radius: 17px;
  padding: 22px;
  min-width: 0;
}
.goal,
.eyebrow,
.readings svg,
.readings a,
.use-ai {
  color: var(--sea);
}
.goal,
.readings a {
  padding-inline: 0;
  font-size: 13px;
  gap: 6px;
}
.numbers {
  display: grid;
  grid-template-columns: 1fr 1.3fr 1fr;
  gap: 6px;
  margin: 18px 0;
}
.numbers span,
.history .bar span,
.graph span {
  font-size: 13px;
  color: var(--muted);
}
.numbers b {
  display: block;
  margin-top: 4px;
  font-size: 21px;
}
.numbers small {
  display: inline;
  font-size: 16px;
  color: var(--muted);
  font-weight: 450;
}
.graph {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  text-align: center;
  gap: 4px;
}
.graph small {
  display: block;
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  font-weight: 560;
}
.track {
  height: 73px;
  background: #f0f5f9;
  max-width: 26px;
  margin: 7px auto;
  border-radius: 7px;
  display: flex;
  align-items: end;
  overflow: hidden;
}
.track > div {
  width: 100%;
  background: #52b8aa;
  border-radius: 6px;
}
.graph > div:last-child .track > div {
  background: var(--sea);
}
.graph > div:last-child span {
  color: var(--sea);
  font-weight: 650;
}
.caption {
  text-align: center;
  margin-top: 14px;
  font-size: 12px;
}
.coach {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  background: linear-gradient(125deg, #effbf7 40%, #def6ee);
  border-color: #c5e9df;
  padding-bottom: 70px;
}
.hills {
  width: 59%;
  height: auto;
  position: absolute;
  bottom: 0;
  right: 0;
  z-index: -1;
  pointer-events: none;
}
.coach:has(.actions) .hills {
  width: 42%;
  opacity: 0.64;
}
.eyebrow {
  font-weight: 650;
  gap: 7px;
}
.coach h2 {
  font-size: 24px;
  margin-top: 16px;
}
.pick {
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 10px;
}
.coach .pick h2 {
  margin: 0;
}
.pick button {
  white-space: nowrap;
}
.coach p {
  font-size: 14px;
  color: #3b5f62;
  margin-top: 10px;
  line-height: 1.5;
}
.coach > .primary,
.coach .actions,
dialog .primary {
  margin-top: 20px;
}
.meta {
  font-weight: 550;
  gap: 6px;
  color: #38635e;
  margin-top: 6px;
  font-size: 13px;
}
.coach details {
  border-color: #c5e5dd;
}
.coach summary {
  padding: 7px 0;
}
.coach details p {
  font-size: 13px;
  margin: 0 0 7px;
}
.use-ai {
  background: white;
  border: 1px solid #aadcd3;
  font-size: 13px;
}
button:disabled {
  opacity: 0.55;
  cursor: default;
}
.empty {
  text-align: center;
  padding: 26px 10px 16px;
}
.empty svg,
.session > svg {
  margin: 0 auto 10px;
  width: 38px;
  height: 38px;
  padding: 9px;
  border-radius: 12px;
  color: var(--sea);
  background: #e6f7f4;
}
.empty b {
  display: block;
  font-size: 16px;
}
.session {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
}
.session > svg {
  margin: 0;
}
.session > div {
  flex: 1;
}
.session p {
  font-size: 12px;
}
.session select {
  width: 116px;
  font-size: 13px;
  padding: 9px;
}
.session button {
  color: var(--muted);
}
.metric {
  margin-top: 16px;
  border-bottom: 1px solid var(--line);
  padding: 0 0 14px;
}
.metric b {
  margin-left: auto;
}
.readings a {
  justify-content: start;
  margin-top: 9px;
}
.readings a svg {
  width: 15px;
}
.how {
  margin-bottom: 12px;
  padding: 0 0 8px;
}
.how summary {
  justify-content: start;
}
dialog button.primary {
  width: 100%;
}
@media (max-width: 960px) {
  .fitness {
    padding: 22px 16px;
  }
  .panel {
    padding: 16px;
  }
  .coach {
    padding-bottom: 62px;
  }
  .numbers b {
    font-size: 17px;
  }
  .overview,
  .panels {
    gap: 12px;
  }
  .session {
    gap: 5px;
  }
  .session > svg {
    display: none;
  }
}
@media (max-width: 760px) {
  .fitness {
    padding: 20px 14px;
  }
  .heading {
    margin-bottom: 14px;
    gap: 16px;
  }
  .heading .actions {
    width: 100%;
    gap: 6px;
  }
  .heading button {
    flex: 1;
    font-size: 13px;
    gap: 5px;
    padding: 11px 5px;
  }
  .overview,
  .panels {
    grid-template-columns: 1fr;
    margin-bottom: 12px;
  }
  .coach {
    grid-row: 1;
    padding-bottom: 48px;
  }
  .coach h2 {
    font-size: 21px;
    margin-top: 10px;
  }
  .coach p {
    font-size: 13px;
  }
  .hills {
    max-width: 189px;
  }
  .graph span,
  .numbers span {
    font-size: 12px;
  }
  .track {
    height: 54px;
  }
  .session {
    display: grid;
    grid-template-columns: 1fr auto;
  }
  .session select {
    grid-row: 2;
    width: 100%;
    max-width: 180px;
  }
  .session button {
    grid-row: 1/3;
    grid-column: 2;
  }
}
</style>
