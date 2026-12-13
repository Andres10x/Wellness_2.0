<script setup lang="ts">
import { shallowRef, ref, watch, nextTick, onActivated } from "vue";
import {
  VueFlow,
  useVueFlow,
  Position,
  Handle,
  type Node,
  type Edge,
} from "@vue-flow/core";
import ELK from "elkjs/lib/elk.bundled.js";
import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import {
  Network,
  Plus,
  Maximize,
  Sprout,
  Download,
  PanelLeft,
} from "lucide-vue-next";
import { bundle, type Person } from "../shared/family";
import { cloud } from "./cloud";
import { useFamily } from "./familyStore";
import Documents from "./Documents.vue";
defineProps<{ mobileDemo: boolean }>();
const tree = useFamily();
const elk = new ELK();
const { fitView } = useVueFlow({ id: "family" });
const nodes = shallowRef<Node[]>([]),
  edges = shallowRef<Edge[]>([]);
const open = ref(innerWidth > 740);
const blank = (): Person => ({ id: "", name: "", parents: [] });
const draft = ref(blank());
function edit(person = blank()) {
  draft.value = { ...person, parents: [...person.parents] };
  open.value = true;
  tree.message = "";
}
function fit() {
  fitView({ padding: 0.18, maxZoom: 1.2 });
}
let revision = 0;
async function arrange() {
  const current = ++revision;
  const people = tree.people;
  const links = people.flatMap((p) =>
    p.parents.map((source) => ({
      id: source.length + "-" + source + "-" + p.id,
      source,
      target: p.id,
      type: "smoothstep",
    })),
  );
  const graph = await elk.layout({
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "DOWN",
      "elk.spacing.nodeNode": "36",
      "elk.layered.spacing.nodeNodeBetweenLayers": "90",
    },
    children: people.map((p) => ({ id: p.id, width: 204, height: 78 })),
    edges: links.map((e) => ({
      id: e.id,
      sources: [e.source],
      targets: [e.target],
    })),
  });
  if (current !== revision) return;
  nodes.value = graph.children!.map((n) => ({
    id: n.id,
    type: "person",
    position: { x: n.x!, y: n.y! },
    data: people.find((p) => p.id === n.id)!,
  }));
  edges.value = links;
  await nextTick();
  requestAnimationFrame(fit);
}
watch(() => tree.people, arrange);
onActivated(() => requestAnimationFrame(fit));
tree.load();
async function submit(remove = false) {
  const p = draft.value;
  if (remove && !confirm("Remove this person and their parent links?")) return;
  const people = remove
    ? tree.people
        .filter((n) => n.id !== p.id)
        .map((n) => ({ ...n, parents: n.parents.filter((id) => id !== p.id) }))
    : p.id
      ? tree.people.map((n) => (n.id === p.id ? p : n))
      : [...tree.people, { ...p, id: crypto.randomUUID() }];
  if (await tree.update(people)) {
    draft.value = blank();
    if (innerWidth <= 740) open.value = false;
  }
}
async function download() {
  const text = JSON.stringify(bundle(tree.people), null, 2);
  if (Capacitor.isNativePlatform()) {
    await Share.share({ title: "FHIR R4 family", text }).catch(
      () => (tree.message = "Sharing canceled or unavailable"),
    );
    return;
  }
  const a = document.createElement("a");
  a.download = "family.fhir.json";
  a.href = URL.createObjectURL(
    new Blob([text], { type: "application/fhir+json" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
</script>
<template>
  <header class="family">
    <button aria-label="Toggle family panel" @click="open = !open">
      <PanelLeft />
    </button>
    <strong><Sprout />Wellness</strong>
    <a v-if="!mobileDemo" href="#workflow">Workflow</a>
    <h3 class="grow">Family tree</h3>
    <button class="primary" @click="edit()"><Plus />Add person</button>
  </header>
  <main>
    <aside v-if="open">
      <p v-if="!cloud" class="rounded-lg bg-amber-50 p-3">
        Local demo · Fictional data only. Edits stay on this device.
      </p>
      <button v-else @click="cloud.auth.signOut()">Sign out</button>
      <h3>{{ draft.id ? "Edit person" : "New person" }}</h3>
      <form @submit.prevent="submit()">
        <label
          >Full name<input v-model.trim="draft.name" required maxlength="64"
        /></label>
        <label
          >Parents (up to two)
          <select
            multiple
            v-model="draft.parents"
            class="mt-2 w-full rounded-lg border border-slate-200 p-2"
          >
            <option
              v-for="p in tree.people.filter((n) => n.id !== draft.id)"
              :key="p.id"
              :value="p.id"
            >
              {{ p.name }}
            </option>
          </select></label
        >
        <button class="primary" :disabled="!tree.loaded || tree.busy">
          Save person
        </button>
        <button
          v-if="draft.id"
          type="button"
          class="danger"
          @click="submit(true)"
        >
          Remove person
        </button>
      </form>
      <p role="status">{{ tree.message }}</p>
      <button :disabled="!tree.people.length" @click="download">
        <Download />Export FHIR R4
      </button>
      <Documents v-if="cloud" />
    </aside>
    <section>
      <VueFlow
        id="family"
        v-model:nodes="nodes"
        :edges="edges"
        :nodes-connectable="false"
        :delete-key-code="null"
        :min-zoom="0.05"
        @node-click="edit($event.node.data)"
        @nodes-initialized="fit"
      >
        <template #node-person="{ data }">
          <article class="person Trigger">
            <Handle type="target" :position="Position.Top" /><i>{{
              data.name[0]
            }}</i>
            <div class="line-clamp-2">{{ data.name }}</div>
            <Handle type="source" :position="Position.Bottom" />
          </article>
        </template>
      </VueFlow>
      <nav>
        {{ tree.people.length }} people<button @click="arrange">
          <Network />Auto layout</button
        ><button aria-label="Fit tree" @click="fit"><Maximize /></button>
      </nav>
    </section>
  </main>
</template>
<style scoped>
.person {
  width: 204px;
  height: 78px;
  font-size: 14px;
}
.person i {
  flex: none;
  font-style: normal;
  font-size: 20px;
}
.family h3 {
  margin: 0;
}
</style>
