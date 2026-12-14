<script setup lang="ts">
import {
  VueFlow,
  Handle,
  Position,
  useVueFlow,
  type Node,
  type Edge,
} from "@vue-flow/core";
import { ref, shallowRef, watch, nextTick } from "vue";
import {
  Plus,
  Minus,
  Maximize,
  Network,
  UserPlus,
  Search,
  Check,
} from "lucide-vue-next";
import { useHealth, portrait, type Member } from "./data";
import Edit from "./Edit.vue";
const h = useHealth();
const { fitView, zoomIn, zoomOut, viewport } = useVueFlow();
const nodes = shallowRef<Node[]>([]),
  edges = shallowRef<Edge[]>([]);
const adding = ref(false),
  query = ref("");
function fit() {
  fitView({ padding: 0.1, maxZoom: 1.2, duration: 220 });
}
const generations = ref(0);
function savePositions() {
  const positions = Object.fromEntries(
    nodes.value.map(({ id, position }) => [
      id,
      { x: position.x, y: position.y },
    ]),
  );
  void h.save({ ...h.data, positions });
}
function resetLayout() {
  void h.save({ ...h.data, positions: undefined });
  arrange();
}
function arrange() {
  const levels = new Map<string, number>();
  const rows: Member[][] = [];
  for (const p of h.data.members) {
    const depth =
      Math.max(-1, ...p.parents.map((id) => levels.get(id) ?? 0)) + 1;
    levels.set(p.id, depth);
    (rows[depth] ??= []).push(p);
  }
  generations.value = rows.length;
  const occupied = Object.values(h.data.positions ?? {});
  function place(id: string, x: number, y: number) {
    const saved = h.data.positions?.[id];
    if (saved) return { ...saved };
    while (
      occupied.some(
        (point) => Math.abs(point.x - x) < 180 && Math.abs(point.y - y) < 180,
      )
    )
      x += 192;
    occupied.push({ x, y });
    return { x, y };
  }
  nodes.value = rows.flatMap((row, y) =>
    row.map((p, x) => ({
      id: p.id,
      type: "member",
      position: place(
        p.id,
        (x - (row.length - 1) / 2) * (y === 1 ? 384 : 192),
        y * (innerWidth <= 600 ? 280 : 223),
      ),
      data: p,
    })),
  );
  edges.value = h.data.members.flatMap((p) =>
    p.parents.map((source) => ({
      id: source + "-" + p.id,
      source,
      target: p.id,
      type: "smoothstep",
    })),
  );
  nextTick(() => requestAnimationFrame(fit));
}
watch(
  () => JSON.stringify(h.data.members.map((m) => [m.id, m.parents])),
  arrange,
  { immediate: true },
);
const get = (id: string) => h.data.members.find((p) => p.id === id)!;
const count = (p: Member) =>
  p.entries.filter((e) => e.group === "Conditions").length;
function matches(p: Member) {
  return [p.name, p.role, ...p.entries.map((e) => e.name)]
    .join(" ")
    .toLowerCase()
    .includes(query.value.trim().toLowerCase());
}
</script>
<template>
  <section class="tree">
    <div class="toolbar flex items-center justify-between">
      <div>
        <h1>Family tree</h1>
        <p>
          {{ h.data.members.length }} members · {{ generations }} generations
        </p>
      </div>
      <div class="flex gap-3">
        <label class="search"
          ><Search /><input
            type="search"
            v-model="query"
            placeholder="Search family or condition"
            aria-label="Search family or condition"
        /></label>
        <button class="primary" @click="adding = true">
          <UserPlus />Add member
        </button>
      </div>
    </div>
    <div class="canvas">
      <VueFlow
        v-model:nodes="nodes"
        :edges="edges"
        :min-zoom="0.15"
        :max-zoom="2"
        :nodes-connectable="false"
        :delete-key-code="null"
        @node-drag-stop="savePositions"
        @nodes-initialized="fit"
        @node-click="h.show($event.node.id)"
      >
        <template #node-member="{ id }">
          <button
            class="card"
            :class="{ picked: id === h.selected, dim: !matches(get(id)) }"
            @click="h.show(id)"
          >
            <Handle type="target" :position="Position.Top" />
            <img :src="portrait(id, get(id).avatar)" alt="" /><b>{{
              get(id).name
            }}</b
            ><span>{{ get(id).role }} · {{ get(id).age }}</span>
            <small
              ><span class="dot" />{{ count(get(id)) || "No" }} condition{{
                count(get(id)) === 1 ? "" : "s"
              }}</small
            >
            <Check v-if="id === h.selected" class="tick" />
            <Handle type="source" :position="Position.Bottom" />
          </button>
        </template>
      </VueFlow>
      <div v-if="query" class="results">
        {{ h.data.members.filter(matches).length }} matches
      </div>
      <div class="controls">
        <button aria-label="Zoom out" @click="zoomOut()"><Minus /></button
        >{{ Math.round(viewport.zoom * 100) }}%<button
          aria-label="Zoom in"
          @click="zoomIn()"
        >
          <Plus /></button
        ><button aria-label="Fit tree" @click="fit"><Maximize /></button>
      </div>
      <button class="layout" @click="resetLayout">
        <Network />Auto layout
      </button>
    </div>
    <Edit v-if="adding" @close="adding = false" />
  </section>
</template>
