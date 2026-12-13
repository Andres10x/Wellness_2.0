<script setup lang="ts">
import {
  HeartPulse,
  Network,
  ClipboardList,
  ShieldCheck,
  FlaskConical,
} from "lucide-vue-next";
import { portrait, useHealth } from "./data";
import Profile from "./Profile.vue";
import { useRoute } from "vue-router";
const h = useHealth(),
  route = useRoute();
const links = [
  { url: "/", icon: Network, title: "Family tree" },
  { url: "/records", icon: ClipboardList, title: "Health records" },
  { url: "/prevention", icon: ShieldCheck, title: "Preventive care" },
];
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
      <small class="demo"><FlaskConical />Fictional demo</small
      ><button class="account" aria-label="My profile" @click="h.show('7')">
        <img :src="portrait('7')" alt="" />{{
          h.data.members.find((m) => m.id === "7")?.name
        }}
      </button>
    </div>
  </header>
  <div v-if="h.error" role="alert">{{ h.error }}</div>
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
