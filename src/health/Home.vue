<script setup lang="ts">
import { ref, onUnmounted, watch } from "vue";
import {
  HeartPulse,
  Network,
  ClipboardList,
  ShieldCheck,
} from "lucide-vue-next";
import { portrait, useHealth } from "./data";
import Profile from "./Profile.vue";
import Connections from "./Connections.vue";
import { useRoute } from "vue-router";
const h = useHealth(),
  route = useRoute();
const links = [
  { url: "/", icon: Network, title: "Family tree" },
  { url: "/records", icon: ClipboardList, title: "Health records" },
  { url: "/prevention", icon: ShieldCheck, title: "Preventive care" },
];

const feedback = ref("");
let timeout: number;
watch(
  () => [h.saving, h.saved],
  () => {
    clearTimeout(timeout);
    feedback.value = h.saving
      ? "Saving…"
      : h.saved && !h.pending
        ? "Saved"
        : "";
    if (!h.saving)
      timeout = window.setTimeout(() => (feedback.value = ""), 1800);
  },
);
function warn(e: BeforeUnloadEvent) {
  if (h.pending) {
    e.preventDefault();
    e.returnValue = true;
  }
}
function online() {
  if (h.pending) void h.flush();
}
window.addEventListener("online", online);
window.addEventListener("beforeunload", warn);
onUnmounted(() => {
  clearTimeout(timeout);
  window.removeEventListener("online", online);
  window.removeEventListener("beforeunload", warn);
});
</script>
<template>
  <header class="flex items-center justify-between">
    <div class="brand"><HeartPulse />Kinwell</div>
    <nav class="flex">
      <RouterLink
        v-for="l in links"
        :key="l.url"
        :to="l.url"
        @click="h.panel = false"
        ><component :is="l.icon" />{{ l.title }}</RouterLink
      >
    </nav>
    <div class="flex items-center gap-4">
      <Connections />
      <button class="account" aria-label="My profile" @click="h.show('7')">
        <img :src="portrait('7')" alt="" />{{
          h.data.members.find((m) => m.id === "7")?.name
        }}
      </button>
    </div>
  </header>
  <div
    v-if="h.error || feedback"
    class="fixed bottom-4 left-4 z-50 max-w-[90vw] rounded-lg bg-white px-4 py-2 shadow-lg"
    :role="h.error ? 'alert' : 'status'"
  >
    {{ h.error || feedback }}
    <button v-if="h.error && h.pending" @click="h.flush()">Retry</button>
  </div>
  <main>
    <RouterView :key="route.path" /><button
      v-if="h.panel"
      class="shade"
      aria-label="Close profile"
      @click="h.panel = false"
    /><Profile
      v-if="route.path === '/' || h.panel"
      :key="h.selected + h.expanded"
      :class="{ visible: h.panel, overlay: route.path !== '/' }"
    />
  </main>
</template>
