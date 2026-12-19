import { test } from "node:test";
import assert from "node:assert/strict";
import type { Entry, MealSettings } from "../src/health/data.ts";
import {
  addDays,
  defaults,
  dietaryReview,
  makePlan,
  monday,
} from "../src/health/mealPlan.ts";
import { breakfasts, mains } from "../src/health/recipes.ts";

const week = "2026-12-14";
function entry(name: string, group: Entry["group"] = "Conditions"): Entry {
  return { name, group, detail: "" };
}
function owner(...entries: Entry[]) {
  return { id: "7", role: "You", age: 43, entries };
}
function review(...entries: Entry[]) {
  return dietaryReview([owner(...entries)]);
}
const allergy = (name: string) => entry(name, "Allergies");
function dishes(plan: ReturnType<typeof makePlan>) {
  return plan.days.flatMap((day) => day.meals.map((m) => m.recipe?.name));
}

test("a stable full week, distinct recipes, correct shopping counts and calendar boundaries", () => {
  assert.equal(monday("2027-01-03"), "2026-12-28");
  assert.equal(addDays("2024-02-28", 1), "2024-02-29");
  const plan = makePlan(review(), defaults, week);
  assert.equal(plan.days.length, 7);
  assert.equal(plan.days[6].date, "2026-12-20");
  assert.equal(new Set(dishes(plan)).size, 21);
  assert.equal(
    new Set([...breakfasts, ...mains].map((r) => r.name)).size,
    breakfasts.length + mains.length,
  );
  assert.deepEqual(plan, makePlan(review(), defaults, week));
  assert.notDeepEqual(
    dishes(plan),
    dishes(makePlan(review(), defaults, addDays(week, 7))),
  );
  const all = plan.days.flatMap((day) =>
    day.meals.flatMap((m) => m.recipe!.ingredients),
  );
  for (const key of all)
    assert.equal(plan.shopping.get(key), all.filter((k) => k === key).length);
});

test("use the profile owner only, without matching family history, notes or medicine names", () => {
  const result = dietaryReview([
    {
      ...owner(allergy("Eggs"), entry("Chronic kidney disease")),
      id: "8",
      role: "Mother",
    },
    owner(
      { ...entry("Migraine"), detail: "Hypertension" },
      entry("Diabetes", "Medications"),
    ),
  ]);
  assert.equal(result.focus.length, 0);
  assert.equal(result.reasons.length, 0);
  assert.equal(result.excluded.size, 0);
  assert.match(result.alerts.join(" "), /pharmacist/);
});

test("matched condition names affect priority and can be combined", () => {
  const names = ["Hypertension", "Type 2 diabetes", "High cholesterol"];
  const ordinary = dishes(makePlan(review(), defaults, week));
  for (const name of names) {
    const check = review(entry(name));
    assert.equal(check.focus.length, 1);
    assert.notDeepEqual(dishes(makePlan(check, defaults, week)), ordinary);
  }
  const checks = review(
    ...names.map((name) => entry(name)),
    entry("High blood pressure"),
  );
  assert.equal(checks.focus.length, 3);
});

test("medical exclusions apply to all three slots, alternatives, stale swaps and groceries", () => {
  const result = review(
    entry("Celiac disease"),
    allergy("Milk, SOY & eggs"),
    allergy("Fish allergy"),
    allergy("Sesame"),
    allergy("peanuts"),
  );
  assert.equal(result.reasons.length, 0);
  assert.deepEqual(
    result.excluded,
    new Set(["pasta", "oats", "yoghurt", "tofu", "egg", "salmon"]),
  );
  const saved: MealSettings = {
    style: "Vegetarian",
    avoid: ["avocado"],
    swaps: [
      { date: week, slot: "Breakfast", recipe: breakfasts[0].name },
      { date: week, slot: "Lunch", recipe: mains[1].name },
    ],
  };
  const plan = makePlan(result, saved, week);
  const forbidden = new Set([...result.excluded, "chicken", "avocado"]);
  assert.ok(dishes(plan).every(Boolean));
  for (const list of Object.values(plan.options))
    for (const item of list)
      assert.ok(item.ingredients.every((k) => !forbidden.has(k)));
  for (const k of plan.shopping.keys()) assert.ok(!forbidden.has(k));
  assert.ok(review(entry("Lactose intolerance")).excluded.has("yoghurt"));
});

test("never relax restrictions when no compatible dish exists", () => {
  const restricted = makePlan(
    review(),
    {
      style: "Plant-based",
      avoid: ["chickpeas", "lentils", "tofu", "beans"],
      swaps: [],
    },
    week,
  );
  assert.equal(restricted.options.Lunch.length, 0);
  assert.ok(
    restricted.days.every(
      (d) => d.meals[0].recipe && !d.meals[1].recipe && !d.meals[2].recipe,
    ),
  );
  assert.ok(
    !restricted.shopping.has("egg") && !restricted.shopping.has("yoghurt"),
  );
});

test("unknown or partial allergy matches, complex needs and ambiguous profiles stop all plans", () => {
  for (const result of [
    review(allergy("milk and unknown ingredient")),
    review(allergy("fruit mix")),
    review(entry("Chronic kidney disease")),
    review(entry("Gestational diabetes")),
    review(entry("Dysphagia")),
    dietaryReview([{ ...owner(), lifeStatus: "Deceased" }]),
    dietaryReview([{ ...owner(), age: 16 }]),
    dietaryReview([{ ...owner(), role: "Sibling" }]),
    dietaryReview([owner(), owner()]),
    dietaryReview([]),
  ]) {
    assert.ok(result.reasons.length);
    const plan = makePlan(result, defaults, week);
    assert.ok(dishes(plan).every((n) => !n));
    assert.equal(plan.shopping.size, 0);
  }
});
