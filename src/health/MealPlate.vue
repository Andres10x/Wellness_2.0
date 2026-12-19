<script setup lang="ts">
import { computed } from "vue";
import type { Slot } from "./mealPlan";
import type { Food, Recipe } from "./recipes";

const props = defineProps<{ recipe: Recipe; slot: Slot }>();
const colours: Partial<Record<Food, string>> = {
  apple: "#d94935",
  pear: "#94a849",
  banana: "#ffe087",
  blueberries: "#3e5188",
  tomato: "#ec4e34",
  pepper: "#df4432",
  carrot: "#f89030",
  avocado: "#8bac35",
  cucumber: "#519f4e",
  zucchini: "#42865a",
  spinach: "#358854",
  broccoli: "#31734c",
  beans: "#703b45",
  lentils: "#af6935",
  chickpeas: "#df9d40",
  salmon: "#f88758",
  tofu: "#ffcd75",
  chicken: "#cf8333",
  egg: "#fffef8",
  seeds: "#699154",
};
const base = computed(() => {
  const items = props.recipe.ingredients;
  if (items.includes("yoghurt") && props.slot === "Breakfast") return "#fffcf4";
  if (items.includes("pasta")) return "#f1bc65";
  if (
    items.includes("rice") ||
    items.includes("quinoa") ||
    items.includes("oats")
  )
    return "#f4dca9";
  return "#b4cf73";
});
const toppings = computed(() =>
  props.recipe.ingredients.filter((k) => colours[k]).slice(0, 4),
);
const positions = computed(() =>
  toppings.value.length <= 2
    ? [
        [-15, -15],
        [15, 15],
      ]
    : toppings.value.length === 3
      ? [
          [-18, -13],
          [20, -8],
          [-2, 20],
        ]
      : [
          [-19, -17],
          [18, 17],
          [-18, 19],
          [18, -19],
        ],
);
</script>

<template>
  <div :class="slot" aria-hidden="true">
    <svg viewBox="0 0 320 148" fill="none">
      <defs>
        <pattern
          :id="slot + '-grain'"
          width="11"
          height="12"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(25)"
        >
          <rect width="11" height="12" :fill="base" />
          <path
            d="M2 3h3m3 5v2"
            stroke="white"
            opacity=".5"
            stroke-width="3"
            stroke-linecap="round"
          />
          <path
            d="M4 10v1M9 4h1"
            stroke="#744510"
            opacity=".14"
            stroke-width="2"
            stroke-linecap="round"
          />
        </pattern>
      </defs>
      <g class="cloth" transform="rotate(-16 60 100)">
        <rect
          x="-10"
          y="-40"
          width="128"
          height="260"
          fill="currentColor"
          opacity=".25"
        />
        <path
          d="M78 -40v260 M88 -40v260 M98 -40v260"
          stroke="#fff"
          opacity=".65"
          stroke-width="3"
        />
      </g>
      <g class="cutlery" stroke-linecap="round">
        <g transform="rotate(-9 60 74)">
          <path
            d="M61 26v21m-6-21v21m12-21v21"
            stroke="#fff"
            stroke-width="4"
          />
          <path d="M61 47v6" stroke="#fff" stroke-width="16" />
          <path d="M61 54v67" stroke="#fff" stroke-width="6" />
        </g>
        <g transform="rotate(9 259 74)">
          <path d="M259 56v66" stroke="#fff" stroke-width="6" />
          <ellipse cx="259" cy="43" rx="13" ry="19" fill="#fff" />
          <path
            d="M253 46q-2-12 6-16"
            stroke="#9eaaaf"
            opacity=".28"
            stroke-width="3"
          />
        </g>
      </g>
      <g transform="translate(160 73)">
        <ellipse cx="2" cy="6" rx="65" ry="64" fill="#233943" opacity=".11" />
        <circle r="65" fill="#fff" />
        <circle r="60" stroke="#eae8df" stroke-width="1.6" />
        <circle
          r="53"
          :fill="'url(#' + slot + '-grain)'"
          stroke="#93490c"
          stroke-opacity=".1"
          stroke-width="3"
        />
        <g
          v-for="(key, i) in toppings"
          :key="key"
          :transform="
            'translate(' +
            positions[i].join(' ') +
            ') rotate(' +
            (i * 45 - 30) +
            ') scale(' +
            (toppings.length < 3 ? 1.25 : 1) +
            ')'
          "
          :fill="colours[key]"
        >
          <g v-if="key === 'egg'">
            <ellipse rx="24" ry="20" fill="#a66938" opacity=".25" cy="2" />
            <ellipse rx="24" ry="20" />
            <circle r="12" fill="#ffab1d" />
            <path
              d="M-7 -4q1-4 7-4"
              stroke="#fff"
              opacity=".65"
              stroke-width="3"
              stroke-linecap="round"
            />
          </g>
          <g v-else-if="key === 'salmon' || key === 'chicken'">
            <rect
              x="-20"
              y="-14"
              width="44"
              height="33"
              rx="9"
              fill="#764123"
            />
            <rect x="-21" y="-17" width="44" height="33" rx="9" />
            <path
              v-for="n in 5"
              :key="n"
              :d="'M' + (n * 7 - 24) + ' -14q-6 16 3 26'"
              :stroke="key === 'salmon' ? '#ffcb98' : '#944822'"
              stroke-width="3"
              opacity=".8"
            />
          </g>
          <g
            v-else-if="
              ['banana', 'tomato', 'cucumber', 'zucchini'].includes(key)
            "
          >
            <g
              v-for="n in 3"
              :key="n"
              :transform="
                'translate(' + (n * 10 - 21) + ' ' + (n === 2 ? -4 : 4) + ')'
              "
            >
              <circle
                r="13"
                stroke="#6a3d1a"
                stroke-opacity=".22"
                stroke-width="2"
              />
              <circle
                r="10"
                fill="#fff3ca"
                :opacity="key === 'tomato' ? 0.22 : 0.76"
              />
              <path
                d="M-5 -4l2 2m6 0 2-2m-5 7v3"
                stroke-width="3"
                stroke-linecap="round"
                :stroke="colours[key]"
              />
            </g>
          </g>
          <g v-else-if="['apple', 'pear', 'avocado', 'pepper'].includes(key)">
            <g
              v-for="n in 4"
              :key="n"
              :transform="
                'rotate(' +
                (n * 13 - 34) +
                ' -21 12) translate(0 ' +
                (n * 4 - 9) +
                ')'
              "
            >
              <path
                d="M-22 -5q17 36 43 0Q-2 6-22-5Z"
                stroke="#70340a"
                stroke-opacity=".2"
                stroke-width="2"
              />
              <path
                d="M-21 -6q19 28 42 0Q1 3-21-6Z"
                :fill="
                  key === 'avocado'
                    ? '#d9e872'
                    : key === 'pepper'
                      ? '#ff8560'
                      : '#fff6d2'
                "
              />
            </g>
          </g>
          <g v-else-if="key === 'spinach'">
            <g v-for="n in 6" :key="n" :transform="'rotate(' + n * 60 + ')'">
              <ellipse
                cy="-12"
                ry="15"
                rx="10"
                stroke="#236740"
                stroke-width="1.3"
              />
              <path
                d="M0 0v-22m0 14-6-6m6 3 5-6"
                stroke="#88ba53"
                stroke-width="1.4"
              />
            </g>
          </g>
          <g v-else-if="key === 'tofu' || key === 'carrot'">
            <rect
              v-for="n in 7"
              :key="n"
              :transform="'rotate(' + n * 60 + ')'"
              x="-6"
              :y="n === 7 ? -6 : 7"
              width="13"
              height="13"
              rx="3"
              stroke="#c07926"
              stroke-width="1.4"
            />
          </g>
          <g v-else>
            <g
              v-for="n in key === 'seeds' ? 21 : 12"
              :key="n"
              :transform="
                'rotate(' +
                n * 137 +
                ') translate(0 ' +
                Math.sqrt(n) * (key === 'seeds' ? 4 : 5) +
                ')'
              "
            >
              <ellipse
                :rx="key === 'seeds' ? 2.6 : 7"
                :ry="key === 'seeds' ? 5 : 7"
                stroke="#41220f"
                stroke-opacity=".18"
                stroke-width="1.3"
              />
              <circle cx="-2" cy="-3" r="2" fill="#fff" opacity=".32" />
            </g>
          </g>
        </g>
      </g>
    </svg>
  </div>
</template>

<style scoped>
div {
  display: grid;
  place-items: center;
  overflow: hidden;
}
.Breakfast {
  background: #ffefd9;
  color: #efab6b;
}
.Lunch {
  background: #e1f4eb;
  color: #67bfa7;
}
.Dinner {
  background: #e7effc;
  color: #92acdf;
}
svg {
  display: block;
  width: 100%;
  height: auto;
  stroke-width: 0;
}
@media (max-width: 760px) {
  svg {
    width: 212%;
    max-width: none;
    grid-area: 1/1;
  }
  .cloth,
  .cutlery {
    display: none;
  }
}
</style>
