<script setup lang="ts">
import { paths } from "./paths";
import { computed, ref, shallowRef, watch } from "vue";
import { BookOpen, Plug } from "lucide-vue-next";
import { useRoute } from "vue-router";
import { portrait, useHealth } from "./data";
import RecordAssistant from "./RecordAssistant.vue";
import type { RecordText } from "../../supabase/functions/_shared/recordGuide";
const h = useHealth(),
  route = useRoute(),
  q = ref(""),
  mine = ref(false);
const selected = shallowRef<{ person: string; record: RecordText }>();
watch(
  () => h.data,
  () => {
    selected.value = undefined;
  },
);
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
        e: RecordText;
        documentDate?: string;
        attached?: boolean;
      }[] = m.entries.map(({ document, documentDate, ...e }) => ({
        m,
        e,
        documentDate,
        attached: !!document,
      }));
      if (m.lifeStatus === "Deceased" && m.causeOfDeath) {
        records.push({
          m,
          e: {
            group: "Reported cause of death",
            name: m.causeOfDeath,
            detail: "",
          },
        });
      }
      return records;
    })
    .filter(({ m, e, documentDate }) =>
      [m.name, e.group, e.name, e.procedureDate, documentDate]
        .join(" ")
        .toLowerCase()
        .includes(q.value.toLowerCase()),
    ),
);
</script>
<template>
  <section class="page">
    <template v-if="route.path === paths.records">
      <div class="record-heading">
        <h1>Health records</h1>
        <RouterLink class="secondary" :to="paths.recordConnections"
          ><Plug aria-hidden="true" />Connect apps</RouterLink
        >
      </div>
      <p class="intro">
        Choose <strong>Explain</strong> for plain-language definitions and
        questions to ask at your next visit.
      </p>
      <div class="filters">
        <input
          type="search"
          aria-label="Search records"
          placeholder="Search by name, category or date"
          v-model="q"
        />
        <label class="choice"
          ><input type="checkbox" v-model="mine" />My records only</label
        >
      </div>
      <p>{{ rows.length }} {{ rows.length === 1 ? "record" : "records" }}</p>
      <div
        class="row record"
        v-for="({ m, e, documentDate, attached }, i) in rows"
        :key="i"
      >
        <button class="open-record" @click="h.show(m.id, e.group)">
          <img :src="portrait(m.id, m.avatar)" alt="" />
          <span>
            <b>{{ e.name }}</b>
            <span class="meta"
              >{{ m.name }} · {{ e.group
              }}{{
                e.procedureDate ? " · Procedure date " + e.procedureDate : ""
              }}</span
            >
            <span v-if="documentDate || attached" class="meta">
              {{ attached ? "Document attached" : "Document date"
              }}{{ documentDate ? " · " + documentDate : "" }}
            </span>
          </span>
        </button>
        <button
          class="secondary explain"
          :aria-label="'Explain ' + e.name + ' for ' + m.name"
          aria-haspopup="dialog"
          @click="selected = { person: m.name, record: e }"
        >
          <BookOpen aria-hidden="true" />Explain
        </button>
      </div>
      <RecordAssistant
        v-if="selected"
        v-bind="selected"
        @close="selected = undefined"
      />
    </template>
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

<style scoped>
.record-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.page .record-heading h1 {
  margin: 0;
}
.record-heading a {
  font-size: 13px;
  padding: 9px 12px;
  gap: 6px;
}
.intro {
  font-size: 14px;
}
.filters {
  display: flex;
  gap: 18px;
  align-items: center;
  margin: 20px 0 14px;
}
.filters .choice {
  flex: none;
  margin: 0;
}
.record {
  padding: 8px 0;
}
.open-record {
  text-align: left;
  justify-content: flex-start;
  flex: 1;
  min-width: 0;
  gap: 14px;
  padding: 8px 4px;
}
.open-record img {
  flex: none;
}
.open-record b {
  font-size: 15px;
}
.meta {
  display: block;
  color: var(--muted);
  font-size: 13px;
  margin-top: 4px;
  font-weight: 400;
  line-height: 1.45;
}
.explain {
  gap: 7px;
  padding: 10px 13px;
}
@media (max-width: 540px) {
  .filters {
    align-items: start;
    flex-direction: column;
    gap: 12px;
  }
  .open-record {
    gap: 9px;
  }
  .open-record img {
    width: 30px;
    height: 30px;
  }
  .explain {
    font-size: 13px;
    padding: 11px 8px;
  }
}
</style>
