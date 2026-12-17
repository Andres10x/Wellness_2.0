<script setup lang="ts">
import { ageOf } from "./dates";
import {
  VueFlow,
  Handle,
  Position,
  useVueFlow,
  type Edge,
} from "@vue-flow/core";
import { computed, ref, watch, nextTick } from "vue";
import {
  Plus,
  Minus,
  Maximize,
  Network,
  ArrowDownUp,
  UserPlus,
  Search,
  Check,
} from "lucide-vue-next";
import { useHealth, portrait, type Member } from "./data";
import { surnameColours } from "./surnameColours";
import { treeLayout } from "./generations";
import Edit from "./Edit.vue";
import SharedProfiles from "./SharedProfiles.vue";
import { useImportedFamily } from "./importFamily";
import { sync, type Connection } from "./connections";
const h = useHealth();
const { members, opened, failed, layouts } = useImportedFamily(
  () => h.data.members,
);
// Prefer an existing personal arrangement. Otherwise follow the largest shared
// tree until the viewer explicitly chooses another layout.
const choice = ref<string>();
const shared = computed(() =>
  choice.value === undefined
    ? Object.keys(h.data.positions ?? {}).length
      ? undefined
      : layouts.value[0]
    : layouts.value.find((layout) => layout.id === choice.value),
);
function chooseLayout(event: Event) {
  flipped.value = false;
  choice.value = (event.target as HTMLSelectElement).value;
}
function select(id: string) {
  const source = get(id)?.source;
  if (source) opened.value = source;
  else h.show(id);
}
const cardColours = computed(() => surnameColours(members.value));
// Use one graph store. A v-model update from the initial local render can
// otherwise overwrite a shared tree that resolves during the same tick.
const {
  nodes,
  edges,
  setNodes,
  setEdges,
  dimensions,
  setCenter,
  findNode,
  fitView,
  zoomIn,
  zoomOut,
  viewport,
} = useVueFlow();
const sides = Object.values(Position);
const adding = ref(false),
  query = ref("");
function fit() {
  fitView({ padding: 0.1, maxZoom: 1.2, duration: 220 });
}
const generations = ref(0);
function savePositions() {
  if (shared.value) return;
  routeLinks();
  const positions = Object.fromEntries(
    nodes.value
      .filter((n) => !get(n.id)?.source)
      .map(({ id, position }) => [id, { x: position.x, y: position.y }]),
  );
  void h.save({ ...h.data, positions });
}
const flipped = ref(false);
function resetLayout(reverse = false) {
  choice.value = "";
  flipped.value = reverse;
  if (h.data.positions) void h.save({ ...h.data, positions: undefined });
  arrange();
}
function centreTree() {
  if (shared.value) return fit();
  const self = members.value.find((m) => m.role === "You") ?? members.value[0];
  const focus = self && findNode(self.id);
  if (!focus) return fit();
  const { width, height } = focus.dimensions;
  const { x, y } = focus.position;
  let halfWidth = width / 2,
    halfHeight = height / 2;
  for (const { position } of nodes.value) {
    halfWidth = Math.max(halfWidth, Math.abs(position.x - x) + width / 2);
    halfHeight = Math.max(halfHeight, Math.abs(position.y - y) + height / 2);
  }
  const zoom = Math.min(
    1.2,
    dimensions.value.width / (2.2 * halfWidth),
    dimensions.value.height / (2.2 * halfHeight),
  );
  setCenter(x + width / 2, y + height / 2, { zoom });
}
// Pick the facing card edges again after a drag, including saved free-form layouts.
function routeLinks(links: Edge[] = edges.value) {
  const positions = new Map(nodes.value.map((n) => [n.id, n.position]));
  setEdges(
    links.map((edge) => {
      const a = positions.get(edge.source)!,
        b = positions.get(edge.target)!;
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const [sourceHandle, targetHandle] =
        Math.abs(dy) >= (innerWidth <= 600 ? 190 : 158)
          ? dy > 0
            ? [Position.Bottom, Position.Top]
            : [Position.Top, Position.Bottom]
          : Math.abs(dx) > 340
            ? [Position.Bottom, Position.Bottom]
            : dx > 0
              ? [Position.Right, Position.Left]
              : [Position.Left, Position.Right];
      return { ...edge, sourceHandle, targetHandle };
    }),
  );
}
function arrange() {
  const layout = shared.value;
  const saved =
    layout?.positions ?? new Map(Object.entries(h.data.positions ?? {}));
  const { self, rows, relatives, positions } = treeLayout(
    members.value,
    saved,
    innerWidth <= 600,
    flipped.value,
  );
  generations.value = rows.length;
  setNodes(
    rows.flatMap(([, row]) =>
      row.map((p) => ({
        id: p.id,
        type: "member",
        position: positions.get(p.id)!,
        data: p,
      })),
    ),
  );
  const ids = new Set(nodes.value.map((n) => n.id));
  const links: Edge[] = [];
  function link(source: string, target: string, indirect = false) {
    links.push({
      id: JSON.stringify([source, target]),
      source,
      target,
      type: "default", // Vue Flow cubic Bézier curves for all family links.
      class: indirect ? "relative-link" : "parent-link",
      selectable: false,
      deletable: false,
      ariaLabel: indirect
        ? get(source).name + " is related to " + get(target).name
        : get(source).name + " is a parent of " + get(target).name,
    });
  }
  for (const child of members.value) {
    for (const parent of new Set(child.parents)) {
      if (parent !== child.id && ids.has(parent)) link(parent, child.id);
    }
  }
  // Detached branches in a shared tree are relative to its sender.
  const graph = layout?.graph;
  if (graph && ids.has(graph.self.id)) {
    for (const { id, role } of graph.relatives) {
      if (ids.has(id) && role !== "Cousin") link(graph.self.id, id, true);
    }
  }
  for (const { id, role } of relatives) {
    if (!graph?.positions.has(id) && role !== "Cousin") link(self.id, id, true);
  }
  routeLinks(links);
  nextTick(() => {
    requestAnimationFrame(centreTree);
  });
}
watch(
  () =>
    JSON.stringify([
      members.value.map((m) => [m.id, m.role, m.parents, m.momId, m.dadId]),
      shared.value?.id,
      shared.value && [...shared.value.positions],
      shared.value?.graph?.relatives,
    ]),
  arrange,
  { immediate: true },
);
function get(id: string): Member & { source?: Connection } {
  return members.value.find((p) => p.id === id)!;
}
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
        <p>{{ members.length }} members · {{ generations }} generations</p>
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
    <div class="family-key" v-if="edges.length || layouts.length">
      <span v-if="edges.some((e) => e.class === 'parent-link')"
        >Parent and child</span
      >
      <span
        class="indirect"
        v-if="edges.some((e) => e.class === 'relative-link')"
        >{{
          shared?.graph ? "Family relationship" : "Relationship to you"
        }}</span
      >
      <label v-if="layouts.length" class="layout-source">
        Layout
        <select
          aria-label="Tree layout"
          :value="shared?.id ?? ''"
          @change="chooseLayout"
        >
          <option value="">My layout</option>
          <option v-for="layout in layouts" :key="layout.id" :value="layout.id">
            {{ layout.name }}
          </option>
        </select>
      </label>
    </div>
    <p v-if="failed" role="status">
      Some shared profiles could not load. Refresh Family links to retry.
    </p>
    <div class="canvas">
      <VueFlow
        :min-zoom="shared ? 0.04 : 0.15"
        :max-zoom="2"
        :nodes-connectable="false"
        :nodes-draggable="!shared"
        :delete-key-code="null"
        @node-drag-stop="savePositions"
        @nodes-initialized="centreTree"
        @node-click="select($event.node.id)"
      >
        <template #node-member="{ id }">
          <template v-for="side in sides" :key="side">
            <Handle :id="side" type="source" :position="side" />
            <Handle :id="side" type="target" :position="side" />
          </template>
          <button
            v-if="get(id)"
            class="card"
            :style="{ background: cardColours.get(id) }"
            :class="{ picked: id === h.selected, dim: !matches(get(id)) }"
            @click.stop="select(id)"
          >
            <div class="member-photo">
              <img :src="portrait(id, get(id).avatar)" alt="" />
              <span
                v-if="get(id).lifeStatus"
                class="life-status"
                :class="{ deceased: get(id).lifeStatus === 'Deceased' }"
                >{{ get(id).lifeStatus }}</span
              >
            </div>
            <b>{{ get(id).name }}</b><span
              >{{ get(id).role }} · {{ ageOf(get(id)) ?? "Age unknown" }}</span
            >
            <small v-if="get(id).source">View shared profiles</small
            ><small v-else
              ><span class="dot" />{{ count(get(id)) || "No" }} condition{{
                count(get(id)) === 1 ? "" : "s"
              }}</small
            >
            <Check v-if="id === h.selected" class="tick" />
          </button>
        </template>
      </VueFlow>
      <div v-if="query" class="results">
        {{ members.filter(matches).length }} matches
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
      <div class="layout flex">
        <button
          title="Centre on you with ancestors above"
          @click="resetLayout()"
        >
          <Network />Auto layout
        </button>
        <button
          aria-label="Flip generations"
          :aria-pressed="flipped"
          :title="flipped ? 'Show ancestors above' : 'Show descendants above'"
          @click="resetLayout(!flipped)"
        >
          <ArrowDownUp />
        </button>
      </div>
    </div>
    <SharedProfiles
      v-if="opened"
      :link="opened"
      @close="
        opened = undefined;
        sync();
      "
    />
    <Edit v-if="adding" @close="adding = false" />
  </section>
</template>

<style scoped>
.layout-source {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 550;
}
.layout-source select {
  width: auto;
  max-width: min(62vw, 245px);
  padding: 6px 8px;
  font-size: 13px;
  text-overflow: ellipsis;
}
@media (max-width: 600px) {
  .layout-source {
    margin-left: 0;
  }
}
</style>
