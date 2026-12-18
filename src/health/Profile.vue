<script setup lang="ts">
import { ageLabel } from "./dates";
import { ref, computed } from "vue";
import {
  Activity,
  Pill,
  Flower2,
  Scissors,
  Syringe,
  ChevronDown,
  Pencil,
  Plus,
  X,
  Trash2,
} from "lucide-vue-next";
import { groups, useHealth, portrait } from "./data";
import Edit from "./Edit.vue";
import DeleteMember from "./DeleteMember.vue";
import { links } from "./connections";
const h = useHealth(),
  person = computed(() => h.current),
  mode = ref(""),
  index = ref<number>();
const icons = [Activity, Pill, Flower2, Scissors, Syringe];
function entries(g: string) {
  return person.value.entries
    .map((e, i) => ({ ...e, i }))
    .filter((e) => e.group === g);
}
function remove(i: number) {
  if (
    confirm(
      person.value.entries[i].document
        ? "Delete this record and its attached document?"
        : "Remove this record?",
    )
  )
    h.update({
      ...person.value,
      entries: person.value.entries.filter((_, j) => i !== j),
    });
}
</script>
<template>
  <aside aria-label="Member profile">
    <div class="flex items-center justify-between">
      <h2>Member profile</h2>
      <button class="close" aria-label="Close profile" @click="h.panel = false">
        <X />
      </button>
    </div>
    <div class="identity">
      <img :src="portrait(person.id, person.avatar)" alt="" />
      <div>
        <h2>{{ person.name }}</h2>
        <p>
          {{ person.role }} · {{ ageLabel(person)
          }}{{ person.lifeStatus === "Alive" ? " · Alive" : "" }}
        </p>
        <p v-if="person.birthDate">Born {{ person.birthDate }}</p>
        <p v-if="person.deathDate">Died {{ person.deathDate }}</p>
      </div>
      <button aria-label="Edit profile" @click="mode = 'person'">
        <Pencil />
      </button>
    </div>
    <p
      v-for="link in links.filter((l) => l.member === person.id)"
      :key="link.id"
    >
      {{ link.state }} · {{ link.email }} · Records private
    </p>
    <div v-if="person.lifeStatus === 'Deceased'">
      <h3>Reported cause of death</h3>
      <p class="wrap-anywhere">{{ person.causeOfDeath ?? "Not recorded" }}</p>
    </div>
    <h3>Medical history</h3>
    <details v-for="(g, j) in groups" :key="g" :open="g === h.expanded">
      <summary>
        <i><component :is="icons[j]" /></i>{{ g
        }}<small>{{ entries(g).length }}</small
        ><ChevronDown />
      </summary>
      <div v-for="e in entries(g)" :key="e.i" class="entry">
        <button
          @click="
            index = e.i;
            mode = 'record';
          "
        >
          <b>{{ e.name }}</b>
          <p v-if="e.procedureDate">Procedure date · {{ e.procedureDate }}</p>
          <p v-if="e.documentDate">Document date · {{ e.documentDate }}</p>
          <p v-if="e.document">Document attached · Edit to download</p>
          <p>{{ e.detail || "No notes" }}</p></button
        ><button :aria-label="'Remove ' + e.name" @click="remove(e.i)">
          <Trash2 />
        </button>
      </div>
      <p v-if="!entries(g).length" class="py-3">No records added.</p>
    </details>
    <button
      class="secondary w-full mt-5"
      @click="
        index = undefined;
        mode = 'record';
      "
    >
      <Plus />Add record
    </button>
    <button
      v-if="person.id !== '7' && person.role !== 'You'"
      class="delete-member"
      @click="mode = 'delete'"
    >
      <Trash2 aria-hidden="true" />Delete family member
    </button>
    <DeleteMember
      v-if="mode === 'delete'"
      :member="person"
      @close="mode = ''"
    />
    <Edit
      v-else-if="mode"
      :record="mode === 'record'"
      :edit="mode === 'person'"
      :index="mode === 'record' ? index : undefined"
      @close="mode = ''"
    />
  </aside>
</template>

<style scoped>
.delete-member {
  color: #a32c3a;
  width: 100%;
  margin-top: 16px;
  padding: 12px;
}
.delete-member:hover {
  background: #fff1f2;
}
</style>
