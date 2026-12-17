<script setup lang="ts">
import {
  VueFlow,
  Handle,
  Position,
  useVueFlow,
  type Node,
  type Edge,
} from "@vue-flow/core";
import { computed, ref, shallowRef, watch, nextTick } from "vue";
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
import { generationRows } from "./generations";
import Edit from "./Edit.vue";
const h = useHealth();
const cardColours = computed(() => surnameColours(h.data.members));
const {
  dimensions,
  setCenter,
  findNode,
  updateNodeInternals,
  fitView,
  zoomIn,
  zoomOut,
  viewport,
} = useVueFlow();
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
const flipped = ref(false);
function resetLayout(reverse = false) {
  flipped.value = reverse;
  if (h.data.positions) void h.save({ ...h.data, positions: undefined });
  arrange();
}
function centreTree() {
  const self =
    h.data.members.find((m) => m.role === "You") ?? h.data.members[0];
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
const lineKey = {
  mom: "Mom",
  dad: "Dad",
  parent: "Parent",
  child: "Child",
  partner: "Partner",
  sibling: "Sibling",
  relative: "Other relative",
};
type LineKind = keyof typeof lineKey;
function line(kind: LineKind, recorded: boolean) {
  return {
    class: recorded ? kind : "relationship-link " + kind,
    data: { kind },
    ariaLabel:
      lineKey[kind] + (recorded ? " (parent link)" : " (relationship to you)"),
  };
}
function relativeKind(role: string): LineKind {
  if (/^(mother|mom|mum|adoptive mother|stepmother)$/i.test(role)) return "mom";
  if (/^(father|dad|adoptive father|stepfather)$/i.test(role)) return "dad";
  if (/^(parent|adoptive parent|stepparent)$/i.test(role)) return "parent";
  if (
    /^(daughter|son|child|adopted child|stepchild|stepdaughter|stepson)$/i.test(
      role,
    )
  )
    return "child";
  if (/^(spouse|partner|wife|husband)$/i.test(role)) return "partner";
  if (/(sibling|brother|sister)$/i.test(role)) return "sibling";
  return "relative";
}
const visibleKey = computed(() =>
  (Object.keys(lineKey) as LineKind[]).filter((kind) =>
    edges.value.some((edge) => edge.data?.kind === kind),
  ),
);
function parentLine(child: Member, source: string, selfId: string): LineKind {
  if (source === child.momId) return "mom";
  if (source === child.dadId) return "dad";
  if (source === selfId) return "child";
  const role = get(source).role;
  if (/mother$/i.test(role)) return "mom";
  if (/father$/i.test(role)) return "dad";
  return "parent";
}
function arrange() {
  const { self, rows, relatives } = generationRows(h.data.members);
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
  nodes.value = rows.flatMap(([level, row]) =>
    row.map((p, x) => ({
      id: p.id,
      type: "member",
      position: place(
        p.id,
        (x - (level === 0 ? row.indexOf(self) : (row.length - 1) / 2)) *
          (level === -1 && row.length === 2 ? 384 : 192),
        level * (flipped.value ? -1 : 1) * (innerWidth <= 600 ? 280 : 223),
      ),
      data: p,
    })),
  );
  edges.value = h.data.members.flatMap((p) =>
    p.parents
      .filter((source) => get(source))
      .map((source) => ({
        ...line(parentLine(p, source, self.id), true),
        id: source + "-" + p.id,
        source,
        target: p.id,
        targetHandle: "parent",
        type: "smoothstep",
      })),
  );
  for (const { id, level } of relatives) {
    const kind = relativeKind(get(id).role);
    edges.value.push({
      id: "relative:" + id,
      source: level < 0 ? id : self.id,
      target: level < 0 ? self.id : id,
      targetHandle: level === 0 ? "peer" : "parent",
      type: "smoothstep",
      pathOptions: { offset: kind === "partner" ? 38 : 20 },
      ...line(kind, false),
    });
  }
  nextTick(() => {
    updateNodeInternals();
    requestAnimationFrame(centreTree);
  });
}
watch(
  () =>
    JSON.stringify(
      h.data.members.map((m) => [m.id, m.role, m.parents, m.momId, m.dadId]),
    ),
  arrange,
  { immediate: true },
);
function get(id: string) {
  return h.data.members.find((p) => p.id === id)!;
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
    <ul
      v-if="visibleKey.length"
      class="line-key"
      aria-label="Family relationship lines"
    >
      <li v-for="kind in visibleKey" :key="kind" :class="kind">
        <svg width="36" height="8" aria-hidden="true">
          <path d="M2 4 H34" />
        </svg>
        {{ lineKey[kind] }}
      </li>
    </ul>
    <div class="canvas" :style="{ '--link-scale': 1 / viewport.zoom }">
      <VueFlow
        v-model:nodes="nodes"
        :edges="edges"
        :min-zoom="0.15"
        :max-zoom="2"
        :nodes-connectable="false"
        :delete-key-code="null"
        @node-drag-stop="savePositions"
        @nodes-initialized="centreTree"
        @node-click="h.show($event.node.id)"
      >
        <template #node-member="{ id }">
          <button
            class="card"
            :style="{ backgroundColor: cardColours.get(id) }"
            :class="{ picked: id === h.selected, dim: !matches(get(id)) }"
            @click="h.show(id)"
          >
            <Handle
              id="parent"
              type="target"
              :position="flipped ? Position.Bottom : Position.Top"
            />
            <Handle
              id="peer"
              type="target"
              :position="flipped ? Position.Top : Position.Bottom"
            />
            <div class="member-photo">
              <img :src="portrait(id, get(id).avatar)" alt="" />
              <span
                v-if="get(id).lifeStatus"
                class="life-status"
                :class="{ deceased: get(id).lifeStatus === 'Deceased' }"
                >{{ get(id).lifeStatus }}</span
              >
            </div>
            <b>{{ get(id).name }}</b
            ><span>{{ get(id).role }} · {{ get(id).age }}</span>
            <small
              ><span class="dot" />{{ count(get(id)) || "No" }} condition{{
                count(get(id)) === 1 ? "" : "s"
              }}</small
            >
            <Check v-if="id === h.selected" class="tick" />
            <Handle
              type="source"
              :position="flipped ? Position.Top : Position.Bottom"
            />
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
    <Edit v-if="adding" @close="adding = false" />
  </section>
</template>
