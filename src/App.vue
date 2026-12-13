<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import {
  VueFlow,
  Handle,
  Position,
  useVueFlow,
  type Connection,
} from "@vue-flow/core";
import {
  Sprout,
  Zap,
  Mail,
  Clock3,
  Split,
  ClipboardCheck,
  CircleStop,
  Plus,
  Minus,
  Maximize,
  Save,
  Trash2,
  ChevronRight,
  Layers,
  MousePointer2,
  PanelLeft,
  X,
} from "lucide-vue-next";
import { kinds, type Kind } from "../shared/model.ts";
import { useWorkflow } from "./store";
const store = useWorkflow();
const { flow, status } = storeToRefs(store);
const { fitView, zoomIn, zoomOut, viewport } = useVueFlow({ id: "workflow" });
const icons = {
  Trigger: Zap,
  Message: Mail,
  Delay: Clock3,
  Condition: Split,
  Task: ClipboardCheck,
  End: CircleStop,
};
const hints = {
  Trigger: "Start a workflow",
  Message: "Send an email",
  Delay: "Wait for a duration",
  Condition: "Split the path",
  Task: "Assign an action",
  End: "Finish a path",
};
const selected = ref(""),
  open = ref(innerWidth > 740);
const active = computed(() =>
  flow.value?.nodes.find((n) => n.id === selected.value),
);
const fit = () => fitView({ padding: 0.13, maxZoom: 1.15 });
function select(id: string) {
  selected.value = id;
  if (id) open.value = true;
}
function add(kind: Kind) {
  if (!flow.value) return;
  const nodes = flow.value.nodes;
  const id = crypto.randomUUID();
  nodes.push({
    id,
    type: "step",
    position: {
      x: 0,
      y: nodes.length ? Math.max(...nodes.map((n) => n.position.y)) + 150 : 0,
    },
    data: { kind, title: kind, detail: hints[kind] },
  });
  select(id);
  nextTick(() => requestAnimationFrame(() => fit()));
}
function remove() {
  if (!flow.value) return;
  const id = selected.value;
  flow.value.edges = flow.value.edges.filter(
    (e) => e.source !== id && e.target !== id,
  );
  flow.value.nodes = flow.value.nodes.filter((n) => n.id !== id);
  select("");
}
function connect({ source, target }: Connection) {
  if (
    source !== target &&
    !flow.value?.edges.some((e) => e.source === source && e.target === target)
  )
    flow.value?.edges.push({ id: crypto.randomUUID(), source, target });
}
watch(
  () =>
    flow.value &&
    JSON.stringify([
      flow.value.name,
      flow.value.nodes.map((n) => [n.id, n.position, n.data]),
      flow.value.edges.map((e) => e.id),
    ]),
  (_, old) => {
    if (old) status.value = "Unsaved changes";
  },
);
store.load();
</script>
<template>
  <header>
    <button aria-label="Toggle sidebar" @click="open = !open">
      <PanelLeft />
    </button>
    <a href="#family">Family tree</a>
    <strong><Sprout />Wellness</strong><ChevronRight class="crumb" />
    <input
      v-if="flow"
      aria-label="Workflow name"
      maxlength="80"
      v-model="flow.name"
    />
    <span role="status">{{ status }}</span>
    <button class="primary" :disabled="!flow || store.busy" @click="store.save">
      <Save /> Save
    </button>
  </header>
  <main v-if="flow">
    <aside v-if="open">
      <template v-if="active">
        <h3>
          Step details<button aria-label="Close details" @click="select('')">
            <X />
          </button>
        </h3>
        <i :class="active.data.kind"
          ><component :is="icons[active.data.kind]"
        /></i>
        <label>Title<input maxlength="60" v-model="active.data.title" /></label>
        <label
          >Description<textarea maxlength="120" v-model="active.data.detail" />
        </label>
        <button class="danger" @click="remove"><Trash2 /> Delete step</button>
      </template>
      <template v-else>
        <h3><Layers /> Step library</h3>
        <p>Click a step to add it to the canvas.</p>
        <button
          class="item"
          v-for="kind in kinds"
          :key="kind"
          @click="add(kind)"
        >
          <i :class="kind"><component :is="icons[kind]" /></i>
          <div>
            {{ kind }}<small>{{ hints[kind] }}</small>
          </div>
          <Plus />
        </button>
        <footer>
          <MousePointer2 />Drag between dots to connect steps. Select a
          connection and press Delete to remove it.
        </footer>
      </template>
    </aside>
    <section>
      <VueFlow
        id="workflow"
        v-model:nodes="flow.nodes"
        v-model:edges="flow.edges"
        fit-view-on-init
        :min-zoom="0.1"
        :delete-key-code="['Delete', 'Backspace']"
        @connect="connect"
        @node-click="select($event.node.id)"
        @pane-click="select('')"
        :default-edge-options="{ type: 'smoothstep' }"
      >
        <template #node-step="{ data }">
          <article :class="data.kind">
            <Handle type="target" :position="Position.Top" />
            <i><component :is="icons[data.kind as Kind]" /></i>
            <div>
              <b>{{ data.kind }}</b>{{ data.title
              }}<small>{{ data.detail }}</small>
            </div>
            <Handle type="source" :position="Position.Bottom" />
          </article>
        </template>
      </VueFlow>
      <nav>
        <button aria-label="Zoom out" @click="zoomOut()"><Minus /></button
        >{{ Math.round(viewport.zoom * 100) }}%<button
          aria-label="Zoom in"
          @click="zoomIn()"
        >
          <Plus /></button
        ><button aria-label="Fit workflow" @click="fit"><Maximize /></button>
      </nav>
    </section>
  </main>
</template>
