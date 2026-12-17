<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute } from "vue-router";
import { portrait, useHealth } from "./data";
const h = useHealth(),
  route = useRoute(),
  q = ref(""),
  mine = ref(false);
const tasks = [
  "Update my medication list",
  "Review family history with relatives",
  "Prepare questions for my next visit",
  "Check that my vaccination records are up to date",
];
function toggle(t: string) {
  const a = h.data.tasks;
  h.save({
    ...h.data,
    tasks: a.includes(t) ? a.filter((x) => x !== t) : [...a, t],
  });
}
const rows = computed(() =>
  h.data.members
    .filter((m) => !mine.value || m.id === "7")
    .flatMap((m) => {
      const records: {
        m: typeof m;
        e: { group: string; name: string; procedureDate?: string };
      }[] = m.entries.map((e) => ({ m, e }));
      if (m.lifeStatus === "Deceased" && m.causeOfDeath) {
        records.push({
          m,
          e: { group: "Reported cause of death", name: m.causeOfDeath },
        });
      }
      return records;
    })
    .filter(({ m, e }) =>
      [m.name, e.group, e.name, e.procedureDate]
        .join(" ")
        .toLowerCase()
        .includes(q.value.toLowerCase()),
    ),
);
</script>
<template>
  <section class="page">
    <template v-if="route.path === '/records'"
      ><h1>Health records</h1>
      <input
        type="search"
        aria-label="Search records"
        placeholder="Search by name, category or condition"
        v-model="q"
      />
      <label class="choice"
        ><input type="checkbox" v-model="mine" />My records only</label
      >
      <p>{{ rows.length }} records</p>
      <button
        class="row"
        v-for="({ m, e }, i) in rows"
        :key="i"
        @click="h.show(m.id, e.group)"
      >
        <img :src="portrait(m.id, m.avatar)" alt="" />
        <div>
          {{ m.name }}
          <p>
            {{ e.group }}{{ e.procedureDate ? " · " + e.procedureDate : "" }}
          </p>
        </div>
        <b class="wrap-anywhere">{{ e.name }}</b>
      </button></template
    >
    <template v-else
      ><h1>Preventive care</h1>
      <p>
        Personal checklist · {{ h.data.tasks.length }} of
        {{ tasks.length }} completed
      </p>
      <label class="row" v-for="t in tasks" :key="t"
        ><input
          type="checkbox"
          :checked="h.data.tasks.includes(t)"
          @change="toggle(t)"
        />{{ t }}</label
      >
      <h2 class="mt-8">Conditions reported in multiple profiles</h2>
      <p>Shared entries do not establish an inherited condition.</p>
      <template
        v-for="name in new Set(
          rows.filter((r) => r.e.group === 'Conditions').map((r) => r.e.name),
        )"
        :key="name"
        ><div
          class="row"
          v-if="
            h.data.members.filter((m) =>
              m.entries.some(
                (e) => e.group === 'Conditions' && e.name === name,
              ),
            ).length > 1
          "
        >
          {{ name }}
          <div class="flex flex-wrap">
            <button
              v-for="m in h.data.members.filter((m) =>
                m.entries.some(
                  (e) => e.group === 'Conditions' && e.name === name,
                ),
              )"
              :key="m.id"
              @click="h.show(m.id)"
            >
              {{ m.name }}
            </button>
          </div>
        </div></template
      >
    </template>
  </section>
</template>
