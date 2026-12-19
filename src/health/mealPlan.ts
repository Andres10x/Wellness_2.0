import type { MealSettings, Member } from "./data";
import { ageOf, localDay } from "./dates.ts";
import {
  breakfasts,
  foodKeys,
  foods,
  mains,
  type Food,
  type Recipe,
} from "./recipes.ts";

export const slots = ["Breakfast", "Lunch", "Dinner"] as const;
export type Slot = (typeof slots)[number];
export const defaults: MealSettings = { style: "Mixed", avoid: [], swaps: [] };

// Match entire allergy names. Never count a partial match as a resolved allergy.
const allergens = new Map<string, Food[]>();
function aliases(names: string, ...items: Food[]) {
  for (const name of names.split("|")) allergens.set(name, items);
}
for (const key of foodKeys) {
  aliases(key + "|" + key + "s|" + foods[key][0].toLowerCase(), key);
}
aliases(
  "dairy|dairy products|milk|cow's milk|cow milk|milk protein|lactose|yogurt|greek yogurt|greek yoghurt|casein|whey",
  "yoghurt",
);
aliases("soy|soya|soybean|soybeans|soy beans", "tofu");
aliases("egg white|egg whites|egg yolk|egg yolks", "egg");
aliases("fish|finfish|seafood", "salmon");
aliases("wheat|whole wheat|durum", "pasta");
aliases(
  "gluten|celiac|coeliac|celiac disease|coeliac disease|gluten sensitivity",
  "pasta",
  "oats",
);
aliases("oat|oatmeal|rolled oats", "oats");
aliases("blueberry|berries|berry", "blueberries");
aliases("tomatoes", "tomato");
aliases("bell peppers|bell pepper|red pepper|red peppers", "pepper");
aliases("nightshades", "pepper", "tomato");
aliases("bean|black beans|black bean", "beans");
aliases("legumes|pulses", "beans", "lentils", "chickpeas", "tofu");
aliases("lentil", "lentils");
aliases("chickpea|garbanzo beans", "chickpeas");
aliases("citrus|citrus fruits", "lemon");
aliases("olive oil", "olive");
aliases("pumpkin seeds|pumpkin seed|pumpkin", "seeds");
aliases("poultry", "chicken");
// These named allergens are absent from the ingredients. This says nothing about cross-contact.
aliases(
  "nut|nuts|tree nut|tree nuts|peanut|peanuts|almond|almonds|cashew|cashews|walnut|walnuts|shellfish|shrimp|sesame|sesame seeds|mustard|barley|rye",
);
const nonFood = new Set([
  "pollen",
  "dust",
  "dust mites",
  "penicillin",
  "cat dander",
  "dog dander",
]);

const rules = [
  {
    label: "Blood pressure",
    matches: /^(hypertension|high blood pressure|htn)$/,
    advice:
      "Choose no-salt-added ingredients. The plan favours meals flavoured with herbs, spices or citrus.",
    prefer: ["lemon", "garlic", "dill"],
  },
  {
    label: "Blood sugar",
    matches:
      /^(type [12] diabetes( mellitus)?|diabetes( mellitus)?( type [12])?|t[12]d[m]?|pre[- ]?diabetes)$/,
    advice:
      "Pair whole grains with protein and fibre. Follow your care team’s advice on portions, carbohydrates and timing.",
    prefer: ["beans", "chickpeas", "lentils", "tofu", "egg", "yoghurt"],
  },
  {
    label: "Heart health",
    matches:
      /^(high cholesterol|hyperlipid(ae|e)mia|high ldl|coronary artery disease|hypercholesterol(ae|e)mia)$/,
    advice:
      "The plan favours sources of fibre and unsaturated fat. Replace saturated fats with unsaturated fats when you cook.",
    prefer: ["oats", "beans", "chickpeas", "lentils", "salmon", "avocado"],
  },
] as const;

type Profile = Pick<
  Member,
  "id" | "role" | "entries" | "age" | "birthDate" | "lifeStatus"
>;
export function dietaryReview(members: Profile[]) {
  const owners = members.filter((m) => m.id === "7");
  const me =
    owners.length === 1 && owners[0].role === "You" ? owners[0] : undefined;
  const reasons: string[] = [];
  const alerts: string[] = [];
  const excluded = new Set<Food>();
  const entries = me?.entries ?? [];
  const conditions = entries
    .filter((e) => e.group === "Conditions")
    .map((e) => e.name.trim());
  const allergies = entries.filter(
    (e) =>
      e.group === "Allergies" ||
      (e.group === "Conditions" && /\ballerg(y|ies)\b/i.test(e.name)),
  );
  const matched = conditions.filter((c) =>
    rules.some((rule) => rule.matches.test(c.toLowerCase())),
  );
  const focus = rules.filter((r) =>
    matched.some((c) => r.matches.test(c.toLowerCase())),
  );
  const celiac = conditions.some((c) =>
    /\bco?eliac\b|gluten (intolerance|sensitivity)/i.test(c),
  );
  if (!me || me.lifeStatus === "Deceased" || (ageOf(me) ?? 0) < 18)
    reasons.push(
      "Meal ideas are available for an adult with a current personal profile and a recorded age or date of birth.",
    );
  if (
    conditions.some((c) =>
      /\b(kidney|renal|ckd|esrd|dialysis|heart failure|pregnan\w*|gestational|eating disorder|anorexia|bulimia|dysphagia|phenylketonuria|pku)\b/i.test(
        c,
      ),
    )
  )
    reasons.push(
      "A condition in your records may require individual nutrition targets. Plan meals with your clinician or a registered dietitian.",
    );
  if (celiac) {
    excluded.add("pasta");
    excluded.add("oats");
    alerts.push(
      "Wheat pasta and oats are excluded. Choose certified gluten-free ingredients and prevent cross-contact.",
    );
  }
  if (conditions.some((c) => /lactose intolerance/i.test(c)))
    excluded.add("yoghurt");
  for (const entry of allergies) {
    const names = entry.name.toLowerCase().split(/\s+and\s+|[,;&/+]/);
    let unresolved = false;
    for (let name of names) {
      name = name
        .trim()
        .replace(/^allergy to /, "")
        .replace(/ (allergy|intolerance)$/, "");
      if (nonFood.has(name)) continue;
      const items = allergens.get(name);
      if (!items) unresolved = true;
      else for (const food of items) excluded.add(food);
    }
    if (unresolved)
      reasons.push(
        "Kinwell cannot match “" +
          entry.name +
          "” to a specific allergy rule. Review this entry with your care team before using a meal plan.",
      );
  }
  if (allergies.length)
    alerts.push(
      "Read ingredient lists and “may contain” warnings. Allergy notes and cross-contact are not checked.",
    );
  if (entries.some((e) => e.group === "Medications"))
    alerts.push(
      "Ask your pharmacist about food interactions and meal timing. Kinwell does not check medicines.",
    );
  return {
    focus,
    matched,
    alerts,
    reasons,
    excluded,
    celiac,
    allergies: allergies.map((e) => e.name),
  };
}

export function addDays(date: string, days: number) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function monday(date = localDay()) {
  return addDays(date, -((new Date(date).getUTCDay() + 6) % 7));
}

export function makePlan(
  review: ReturnType<typeof dietaryReview>,
  settings: MealSettings,
  start: string,
) {
  const omit = new Set<string>([...review.excluded, ...settings.avoid]);
  if (settings.style !== "Mixed")
    ["chicken", "salmon"].forEach((k) => omit.add(k));
  if (settings.style === "Plant-based")
    ["egg", "yoghurt"].forEach((k) => omit.add(k));

  // Rank within the eligible set only. Rotate ties each week, then spread
  // preferred recipes across the week without repeats until the pool runs out.
  const week = Math.floor(Date.parse(start) / 604800000);
  function rank(pool: Recipe[]) {
    if (review.reasons.length) return [];
    const offset = week % pool.length;
    const score = (meal: Recipe) =>
      review.focus.filter((rule) =>
        rule.prefer.some((key) => meal.ingredients.includes(key)),
      ).length;
    return [...pool.slice(offset), ...pool.slice(0, offset)]
      .filter((r) => !r.ingredients.some((i) => omit.has(i)))
      .sort((a, b) => score(b) - score(a));
  }
  const morning = rank(breakfasts);
  const other = rank(mains);
  const options = { Breakfast: morning, Lunch: other, Dinner: other };
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    const meals = slots.map((slot, j) => {
      const pool = options[slot];
      const swap = settings.swaps.find(
        (s) => s.date === date && s.slot === slot,
      );
      // Revalidate saved choices after every record or preference change.
      const chosen = pool.find((r) => r.name === swap?.recipe);
      const index = j === 0 ? i : 2 * i + j - 1;
      const recipe =
        chosen ?? (pool.length ? pool[index % pool.length] : undefined);
      return { slot, recipe };
    });
    // A new restriction can shift the default lunch onto a saved dinner.
    if (other.length > 1 && meals[1].recipe === meals[2].recipe) {
      const keepDinner = settings.swaps.some(
        (s) =>
          s.date === date &&
          s.slot === "Dinner" &&
          s.recipe === meals[2].recipe?.name,
      );
      const replace = keepDinner ? meals[1] : meals[2];
      replace.recipe = other.find((r) => r !== replace.recipe);
    }
    return { date, meals };
  });
  const shopping = new Map<Food, number>();
  for (const day of days)
    for (const { recipe } of day.meals)
      for (const item of recipe?.ingredients ?? [])
        shopping.set(item, (shopping.get(item) ?? 0) + 1);
  return { days, options, shopping };
}
