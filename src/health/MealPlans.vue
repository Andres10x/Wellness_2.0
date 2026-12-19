<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import {
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  HeartPulse,
  ShoppingBasket,
  SlidersHorizontal,
  X,
} from "lucide-vue-next";
import { eatingStyles, useHealth, type MealSettings } from "./data";
import {
  addDays,
  defaults,
  dietaryReview,
  makePlan,
  monday,
  type Slot,
} from "./mealPlan";
import { localDay } from "./dates";
import { foodKeys, foods, type Recipe, type Food } from "./recipes";
import { paths } from "./paths";
import MealPlate from "./MealPlate.vue";

const h = useHealth();
const settings = computed(() => h.data.mealSettings ?? defaults);
const review = computed(() => dietaryReview(h.data.members));
const today = localDay();
const chosen = ref(today);
const start = computed(() => monday(chosen.value));
const plan = computed(() =>
  makePlan(review.value, settings.value, start.value),
);
const current = computed(() =>
  plan.value.days.find((d) => d.date === chosen.value)!,
);
const guidance = computed(() => [
  ...review.value.focus.map((r) => r.label),
  ...(review.value.celiac ? ["Gluten exclusions"] : []),
]);
const exclusions = computed(() =>
  [...review.value.excluded].map((key) => foods[key][0]).join(", "),
);
function format(date: string, options: Intl.DateTimeFormatOptions) {
  return new Date(date).toLocaleDateString("en-CA", {
    ...options,
    timeZone: "UTC",
  });
}
const range = computed(() => {
  const end = addDays(start.value, 6);
  const short = { month: "short", day: "numeric" } as const;
  return (
    format(start.value, short) +
    " – " +
    format(end, { ...short, year: "numeric" })
  );
});
const longDate = (date: string) =>
  format(date, { weekday: "long", month: "long", day: "numeric" });

const dialog = ref<HTMLDialogElement>();
const mode = ref<"Preferences" | "Recipe" | "Swap" | "Grocery list">();
const slot = ref<Slot>("Breakfast");
const selected = computed(
  () => current.value.meals.find((m) => m.slot === slot.value)?.recipe,
);
const draft = ref<MealSettings>(defaults);
const checked = ref<Food[]>([]);
const groceries = computed(() =>
  foodKeys.filter((k) => plan.value.shopping.has(k)),
);
function alternatives(meal: Slot) {
  return plan.value.options[meal].filter(
    (r) => !current.value.meals.some((m) => m.recipe === r),
  );
}
const feedback = ref("");
async function open(view: typeof mode.value, meal: Slot = "Breakfast") {
  slot.value = meal;
  mode.value = view;
  if (view === "Preferences")
    draft.value = { ...settings.value, avoid: [...settings.value.avoid] };
  await nextTick();
  dialog.value?.showModal();
  dialog.value?.scrollTo(0, 0);
}
function save(next: MealSettings) {
  void h.save({ ...h.data, mealSettings: next });
  dialog.value?.close();
}
function choose(recipe: Recipe) {
  const date = chosen.value;
  const swaps = settings.value.swaps.filter(
    (s) => s.date !== date || s.slot !== slot.value,
  );
  swaps.push({ date, slot: slot.value, recipe: recipe.name });
  save({ ...settings.value, swaps: swaps.slice(-84) });
  feedback.value = slot.value + " changed to " + recipe.name;
}
function moveTo(date: string) {
  if (monday(date) !== start.value) checked.value = [];
  chosen.value = date;
  feedback.value = longDate(date);
}
</script>

<template>
  <section class="page planner">
    <div class="bar heading">
      <div>
        <h1>Meal plans</h1>
        <p>{{ settings.style }} · A week of meal ideas for you</p>
      </div>
      <div class="actions" v-if="!review.reasons.length">
        <button class="secondary" @click="open('Preferences')">
          <SlidersHorizontal />Preferences
        </button>
        <button
          class="primary"
          @click="open('Grocery list')"
          :disabled="!groceries.length"
        >
          <ShoppingBasket />Grocery list
        </button>
      </div>
    </div>

    <div v-if="review.reasons.length" class="pause">
      <HeartPulse aria-hidden="true" />
      <h2>Review your records first</h2>
      <p v-for="reason in review.reasons" :key="reason">{{ reason }}</p>
      <RouterLink :to="paths.records" class="secondary"
        >Health records <ArrowRight
      /></RouterLink>
    </div>
    <template v-else>
      <details class="guide">
        <summary>
          <HeartPulse aria-hidden="true" />
          <span>
            <b>{{ guidance.join(" · ") || "Build a balanced plate" }}</b>
            <span class="tip">{{
              review.focus[0]?.advice ??
              (review.celiac
                ? "Choose certified gluten-free ingredients and prevent cross-contact."
                : "Fill half your plate with vegetables and fruit, a quarter with whole grains and a quarter with protein foods.")
            }}</span>
            <span class="tip" v-if="exclusions"
              >Excluded by your records · {{ exclusions }}</span
            >
            <span v-if="review.allergies.length" class="tip"
              >Check labels and cross-contact before eating. Allergy notes are
              not checked.</span
            >
          </span>
          <ChevronDown />
        </summary>
        <div class="guide-body">
          <p v-if="review.matched.length">
            <strong>Matching conditions</strong> ·
            {{ review.matched.join(", ") }}
          </p>
          <p v-for="rule in review.focus.slice(1)" :key="rule.label">
            <strong>{{ rule.label }}</strong> · {{ rule.advice }}
          </p>
          <p v-if="review.allergies.length">
            <strong>Allergy entries</strong> · {{ review.allergies.join(", ") }}
          </p>
          <p v-if="settings.avoid.length">
            <strong>Your exclusions</strong> ·
            {{
              foodKeys
                .filter((key) => settings.avoid.includes(key))
                .map((key) => foods[key][0])
                .join(", ")
            }}
          </p>
          <p>
            Kinwell uses your own records. It matches common allergy names,
            coeliac disease and lactose intolerance. Blood pressure,
            cholesterol, coronary artery disease and diabetes entries can change
            which meals appear first. Notes, attachments and relatives’ records
            stay out of the plan.
          </p>
          <div class="sources">
            <button @click="h.show('7', 'Allergies')">
              Review my allergies
            </button>
            <a
              href="https://www.canada.ca/en/health-canada/services/food-guide/eating-support/cooking/make-healthy-meals-plate.html"
              target="_blank"
              rel="noreferrer"
              >Canada’s food guide</a
            >
            <a
              href="https://www.nhlbi.nih.gov/health/dash-eating-plan"
              target="_blank"
              rel="noreferrer"
              >DASH eating plan</a
            >
            <a
              href="https://www.cdc.gov/diabetes/healthy-eating/diabetes-meal-planning.html"
              target="_blank"
              rel="noreferrer"
              >Diabetes meal planning</a
            >
          </div>
        </div>
      </details>
      <div class="bar week">
        <h2><CalendarDays aria-hidden="true" />{{ range }}</h2>
        <div class="actions">
          <button
            aria-label="Previous week"
            @click="moveTo(addDays(chosen, -7))"
          >
            <ChevronLeft />
          </button>
          <button @click="moveTo(today)">Today</button>
          <button aria-label="Next week" @click="moveTo(addDays(chosen, 7))">
            <ChevronRight />
          </button>
        </div>
      </div>
      <div class="dates" role="group" aria-label="Choose a day">
        <button
          v-for="day in plan.days"
          :key="day.date"
          :aria-label="longDate(day.date)"
          :aria-pressed="day.date === chosen"
          :aria-current="day.date === today ? 'date' : undefined"
          @click="moveTo(day.date)"
        >
          {{ format(day.date, { weekday: "short" }) }}
          <b>{{ Number(day.date.slice(-2)) }}</b>
        </button>
      </div>
      <span class="sr-only" role="status">{{ feedback }}</span>
      <div class="meals">
        <article
          v-for="meal in current.meals"
          :key="meal.slot"
          :aria-label="meal.slot"
        >
          <template v-if="meal.recipe">
            <MealPlate :recipe="meal.recipe" :slot="meal.slot" />
            <div class="body">
              <div class="bar meta">
                <strong>{{ meal.slot }}</strong><small
                  ><Clock3 />{{ meal.recipe.minutes }} min</small
                >
              </div>
              <h3>{{ meal.recipe.name }}</h3>
              <p>
                {{
                  meal.recipe.ingredients
                    .map((key) => foods[key][0])
                    .join(" · ")
                }}
              </p>
              <div class="bar links">
                <button
                  @click="open('Recipe', meal.slot)"
                  :aria-label="'View ' + meal.slot.toLowerCase() + ' recipe'"
                >
                  <BookOpen />Recipe
                </button>
                <button
                  v-if="alternatives(meal.slot).length"
                  @click="open('Swap', meal.slot)"
                  :aria-label="'Swap ' + meal.slot.toLowerCase()"
                >
                  <ArrowLeftRight />Swap
                </button>
              </div>
            </div>
          </template>
          <div v-else class="body">
            <strong>{{ meal.slot }}</strong>
            <h3>No matching meals</h3>
            <p>
              Your exclusions still apply. Review your preferences or ask a
              dietitian for more options.
            </p>
          </div>
        </article>
      </div>
      <div class="notes">
        <p v-for="message in review.alerts" :key="message">{{ message }}</p>
        <p>
          General ideas for adults. Check ingredients against your restrictions
          and follow your care team’s advice. Use fictional records only.
        </p>
      </div>
    </template>

    <dialog ref="dialog" aria-labelledby="meal-title" @close="mode = undefined">
      <div class="bar modal-head">
        <h2 id="meal-title">
          {{
            mode === "Recipe"
              ? selected?.name
              : mode === "Swap"
                ? "Swap " + slot.toLowerCase()
                : mode
          }}
        </h2>
        <button aria-label="Close dialog" @click="dialog?.close()">
          <X />
        </button>
      </div>
      <template v-if="mode === 'Recipe' && selected">
        <p>{{ slot }} · {{ selected.minutes }} min · One example serving</p>
        <h3>Ingredients</h3>
        <div v-for="key in selected.ingredients" :key="key" class="bar item">
          <span>{{ foods[key][0] }}</span><span>{{ foods[key][1] }}</span>
        </div>
        <h3>Preparation</h3>
        <p class="method">{{ selected.method }}</p>
        <p>
          Start with cooked grains and pulses where listed. Use no-salt-added
          ingredients. Reheat leftovers to 74°C. Adjust portions with your care
          team.
        </p>
        <p v-for="message in review.alerts" :key="message">{{ message }}</p>
      </template>
      <template v-else-if="mode === 'Swap'">
        <p>
          {{ longDate(chosen) }} · Choose a replacement for
          {{ selected?.name }}.
        </p>
        <button
          class="item option"
          v-for="recipe in alternatives(slot)"
          :key="recipe.name"
          @click="choose(recipe)"
        >
          <span
            ><b>{{ recipe.name }} · {{ recipe.minutes }} min</b>
            <p>
              {{ recipe.ingredients.map((key) => foods[key][0]).join(", ") }}
            </p></span
          ><ArrowRight />
        </button>
      </template>
      <template v-else-if="mode === 'Preferences'">
        <label class="style"
          >Eating style<select v-model="draft.style">
            <option v-for="style in eatingStyles" :key="style">
              {{ style }}
            </option>
          </select></label
        >
        <h3>Foods to leave out</h3>
        <p>
          Choose any ingredients to skip. Exclusions from your records always
          apply.
        </p>
        <div class="avoid">
          <label v-for="key in foodKeys" :key="key" class="choice">
            <input
              v-if="review.excluded.has(key)"
              type="checkbox"
              checked
              disabled
            />
            <input v-else type="checkbox" v-model="draft.avoid" :value="key" />
            {{ foods[key][0] }}
          </label>
        </div>
        <div class="save">
          <button class="primary" @click="save(draft)">Save preferences</button>
        </div>
      </template>
      <template v-else-if="mode === 'Grocery list'">
        <p>
          {{ range }} ·
          {{ groceries.filter((key) => checked.includes(key)).length }} of
          {{ groceries.length }} picked up
        </p>
        <p>
          Counts show how many meals use each ingredient. Check product labels
          before purchasing.
        </p>
        <label class="choice item" v-for="key in groceries" :key="key">
          <input type="checkbox" v-model="checked" :value="key" /><span>{{
            foods[key][0]
          }}</span>
          <small
            >{{ plan.shopping.get(key) }}
            {{ plan.shopping.get(key) === 1 ? "meal" : "meals" }}</small
          >
        </label>
      </template>
    </dialog>
  </section>
</template>

<style scoped>
.planner {
  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
  padding-block: 32px;
  overflow-wrap: anywhere;
}
.bar,
.actions,
.week h2,
.sources {
  display: flex;
  align-items: center;
  gap: 10px;
}
.bar {
  justify-content: space-between;
}
.heading {
  margin-bottom: 22px;
  flex-wrap: wrap;
  gap: 16px;
}
.heading h1 {
  margin: 0;
}
.guide {
  border: 1px solid #cce9e1;
  background: #f0faf7;
  border-radius: 14px;
  padding: 0 18px;
}
.guide summary {
  gap: 14px;
  padding: 15px 0;
}
.guide summary:hover {
  background: transparent;
}
.guide b {
  font-size: 15px;
  color: #006962;
}
.guide svg:first-child {
  height: 36px;
  width: 36px;
  border-radius: 50%;
  background: #d8f3eb;
  color: var(--sea);
  padding: 7px;
  margin-left: 0;
  transform: none;
}
.tip {
  display: block;
  font-size: 13px;
  font-weight: 450;
  line-height: 1.5;
  margin-top: 3px;
  color: #385d60;
}
.guide-body {
  border-top: 1px solid #cce9e1;
  padding: 10px 0;
}
.sources {
  margin-top: 10px;
  flex-wrap: wrap;
  gap: 3px 16px;
}
.sources a,
.sources button {
  padding: 5px 0;
  font-size: 13px;
  color: #006962;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.pause {
  background: #fff9ef;
  border: 1px solid #eddbbb;
  padding: 26px;
  border-radius: 12px;
}
.pause svg:first-child {
  color: #925825;
  width: 28px;
  height: 28px;
  margin-bottom: 10px;
}
.pause a {
  width: fit-content;
  margin-top: 20px;
}
.week {
  margin: 20px 0 10px;
}
.week h2 {
  font-size: 17px;
}
.week .actions {
  gap: 1px;
  border: 1px solid var(--line);
  border-radius: 10px;
}
.week button {
  font-size: 13px;
  color: #355169;
}
.week h2 svg,
.links button:first-child,
.meta strong,
.dates [aria-current] {
  color: var(--sea);
}
.dates,
.meals,
.avoid {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(7, minmax(0, 1fr));
}
.dates button {
  font-size: 13px;
  border: 1px solid var(--line);
  color: var(--muted);
  gap: 9px;
  padding: 13px 0;
}
.dates b {
  font-size: 17px;
  color: #18304c;
}
.dates button[aria-pressed="true"] {
  background: var(--sea);
  border-color: var(--sea);
  color: white;
}
.dates button[aria-pressed="true"] b {
  color: white;
}
.meals {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
  margin-top: 20px;
}
article {
  border: 1px solid var(--line);
  border-radius: 16px;
  overflow: hidden;
  box-shadow: 0 3px 8px #1f44530a;
}
article,
.body {
  display: flex;
  flex-direction: column;
}
.body {
  flex: 1;
  padding: 18px 18px 8px;
}
.meta strong {
  font-size: 13px;
  font-weight: 620;
}
small {
  color: var(--muted);
  gap: 5px;
  font-size: 12px;
}
small svg,
.links svg {
  width: 16px;
  height: 16px;
}
.body h3 {
  margin: 9px 0 0;
  font-size: 19px;
}
.body p {
  line-height: 1.6;
  margin: 7px 0 18px;
}
.links {
  margin-top: auto;
  border-top: 1px solid var(--line);
  padding-top: 6px;
}
.links button {
  padding: 10px 4px;
  gap: 7px;
  font-size: 13px;
}
.links button + button {
  color: #456178;
}
.notes {
  margin: 18px 0 10px;
}
.notes p {
  font-size: 12px;
  margin: 4px 0;
}
button:disabled {
  opacity: 0.55;
  cursor: default;
}
dialog {
  width: min(94vw, 510px);
  padding: 0 24px 24px;
  max-height: 87dvh;
}
.modal-head,
.save {
  background: white;
  position: sticky;
  top: 0;
  padding: 18px 0 9px;
}
.save {
  bottom: 0;
  padding: 12px 0;
}
.save button {
  width: 100%;
}
.style {
  display: block;
  margin-top: 14px;
  font-weight: 600;
}
.style select {
  margin-top: 6px;
}
.avoid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 12px;
  margin-top: 14px;
}
.avoid label {
  margin: 0;
  padding: 8px 0;
  font-size: 13px;
  line-height: 1.4;
}
input {
  flex-shrink: 0;
}
.item {
  margin: 0;
  padding: 12px 0;
  border-bottom: 1px solid var(--line);
}
.item small,
.item span + span {
  color: var(--muted);
  margin-left: auto;
  white-space: nowrap;
}
.item input:checked + span {
  text-decoration: line-through;
  color: var(--muted);
}
.method {
  font-size: 15px;
  color: inherit;
  line-height: 1.65;
  margin-bottom: 14px;
}
.option {
  width: 100%;
  text-align: left;
  justify-content: space-between;
  padding: 15px 6px;
}
.option svg {
  color: var(--sea);
}
@media (max-width: 960px) {
  .planner {
    padding: 22px 18px;
  }
  .meals {
    gap: 12px;
  }
  .body {
    padding: 14px 12px 6px;
  }
  .body h3 {
    font-size: 17px;
  }
}
@media (max-width: 760px) {
  .planner {
    padding: 20px 14px;
  }
  .heading {
    margin-bottom: 14px;
  }
  .heading .actions {
    width: 100%;
  }
  .heading button {
    flex: 1;
    font-size: 13px;
    padding: 11px 5px;
    gap: 6px;
  }
  .guide {
    padding: 0 12px;
  }
  .guide summary {
    align-items: flex-start;
    gap: 9px;
    padding: 12px 0;
  }
  .guide svg:first-child {
    width: 22px;
    height: 22px;
    background: none;
    padding: 0;
  }
  .tip {
    font-size: 12px;
  }
  .week h2 {
    font-size: 15px;
  }
  .week {
    margin-top: 15px;
  }
  .week button {
    padding: 8px 6px;
  }
  .dates {
    gap: 4px;
  }
  .dates button {
    flex-direction: column;
    font-size: 11px;
    gap: 3px;
    padding: 8px 0;
  }
  .dates b {
    font-size: 15px;
  }
  .meals {
    margin-top: 14px;
    grid-template-columns: 1fr;
  }
  article {
    display: grid;
    grid-template-columns: min(31%, 170px) 1fr;
  }
  .body {
    min-width: 0;
  }
  .body p {
    margin: 5px 0 10px;
    font-size: 12px;
  }
  .links {
    padding-top: 0;
  }
  .links button {
    padding: 10px 1px;
  }
  .meta {
    gap: 4px;
  }
  dialog {
    padding-inline: 16px;
  }
}
@media (max-width: 460px) {
  .week h2 svg {
    display: none;
  }
  .week h2 {
    font-size: 14px;
  }
  .week button {
    font-size: 12px;
  }
  .avoid {
    grid-template-columns: 1fr;
  }
}
</style>
