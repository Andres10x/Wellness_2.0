<script setup lang="ts">
import { paths } from "./paths";
import { ref, onUnmounted, watch } from "vue";
import {
  HeartPulse,
  Network,
  ClipboardList,
  ShieldCheck,
  Utensils,
  Dumbbell,
} from "lucide-vue-next";
import AccountMenu from "./AccountMenu.vue";
import { useHealth } from "./data";
import Profile from "./Profile.vue";
import { cloud } from "../cloud";
import { incoming, joining } from "./invitations";
import { notice, sync, working } from "./connections";
import { useRoute } from "vue-router";
const h = useHealth(),
  route = useRoute();
const links = [
  { url: paths.tree, icon: Network, title: "Family tree" },
  { url: paths.records, icon: ClipboardList, title: "Health records" },
  { url: paths.prevention, icon: ShieldCheck, title: "Preventive care" },
  { url: paths.meals, icon: Utensils, title: "Meal plans" },
  { url: paths.fitness, icon: Dumbbell, title: "Fitness" },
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
  if (h.pending || joining.value) {
    e.preventDefault();
    e.returnValue = true;
  }
}
function online() {
  if (h.pending) void h.flush();
}
// Keep the inbox up to date even when its page is closed.
function refreshInbox(event?: Event) {
  if (
    document.hidden ||
    document.querySelector("dialog[open]") ||
    working.value ||
    joining.value ||
    h.pending ||
    route.path === paths.familyLinks
  )
    return;
  void sync(event ? "list" : "check");
}
let timer: number;
if (cloud) {
  timer = window.setInterval(refreshInbox, 60000);
  document.addEventListener("visibilitychange", refreshInbox);
  window.addEventListener("online", refreshInbox);
}
window.addEventListener("online", online);
window.addEventListener("beforeunload", warn);
onUnmounted(() => {
  clearTimeout(timeout);
  clearInterval(timer);
  document.removeEventListener("visibilitychange", refreshInbox);
  window.removeEventListener("online", refreshInbox);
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
    <AccountMenu />
  </header>
  <div
    v-if="h.error || feedback"
    class="fixed bottom-4 left-4 z-50 max-w-[90vw] rounded-lg bg-white px-4 py-2 shadow-lg"
    :role="h.error ? 'alert' : 'status'"
  >
    {{ h.error || feedback }}
    <button v-if="h.error && h.pending" @click="h.flush()">Retry</button>
  </div>
  <div
    v-if="route.path !== paths.familyLinks && (incoming.length || notice)"
    class="inbox"
  >
    <span role="status">{{
      notice
        ? "Check your family links"
        : incoming.length === 1
          ? "1 family invitation"
          : incoming.length + " family invitations"
    }}</span>
    <RouterLink :to="paths.familyLinks" @click="h.panel = false"
      >Review</RouterLink
    >
  </div>
  <main>
    <RouterView :key="route.path" /><button
      v-if="h.panel"
      class="shade"
      aria-label="Close profile"
      @click="h.panel = false"
    /><Profile
      v-if="route.path === paths.tree || h.panel"
      :key="h.selected + h.expanded"
      :class="{ visible: h.panel, overlay: route.path !== paths.tree }"
    />
  </main>
</template>

<style scoped>
@media (max-width: 1230px) {
  nav a {
    padding-inline: 8px;
    gap: 6px;
  }
}
@media (max-width: 880px) {
  nav a {
    padding-inline: 2px;
    line-height: 1.15;
    text-align: center;
  }
}
@media (max-width: 760px) {
  nav a {
    justify-content: start;
    gap: 3px;
  }
}
@media (max-width: 370px) {
  nav {
    gap: 0;
  }
  nav a {
    font-size: 10px;
  }
}
.inbox {
  height: 44px;
  background: #e5f7f4;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
}
.inbox a {
  color: var(--sea);
  text-decoration: underline;
}
.inbox + main {
  height: calc(100dvh - 74px - 44px);
}
@media (max-width: 760px) {
  .inbox + main {
    height: calc(100dvh - 128px - 44px);
  }
}
</style>
