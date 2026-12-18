<script setup lang="ts">
import { paths } from "./paths";
import { useRouter } from "vue-router";
import { ref, onUnmounted } from "vue";
import { ChevronDown, LogOut, UserRound, Users } from "lucide-vue-next";
import { cloud } from "../cloud";
import { incoming, joining } from "./invitations";
import { portrait, useHealth } from "./data";

const h = useHealth();
const router = useRouter();
const root = ref<HTMLElement>();
const trigger = ref<HTMLButtonElement>();
const open = ref(false);
const busy = ref(false);
const error = ref("");

function dismiss(event: Event) {
  if (!root.value?.contains(event.target as Node)) open.value = false;
}
document.addEventListener("pointerdown", dismiss);
document.addEventListener("focusin", dismiss);
onUnmounted(() => {
  document.removeEventListener("pointerdown", dismiss);
  document.removeEventListener("focusin", dismiss);
});
function close() {
  open.value = false;
  trigger.value?.focus();
}
function navigate(path: string) {
  close();
  h.panel = false;
  void router.push(path);
}
async function logout() {
  if (!cloud || busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    if (!(await h.flush())) {
      error.value = "Save pending changes before logging out.";
      return;
    }
    const result = await cloud.auth.signOut({ scope: "local" });
    if (result.error) throw result.error;
  } catch {
    error.value = "Could not log out. Please try again.";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div ref="root" class="relative" @keydown.esc="close">
    <button
      ref="trigger"
      class="account"
      aria-label="Account menu"
      :aria-expanded="open"
      @click="open = !open"
    >
      <img
        :src="portrait('7', h.data.members.find((m) => m.id === '7')?.avatar)"
        alt=""
      />
      <span class="truncate max-w-48">{{
        h.data.members.find((m) => m.id === "7")?.name
      }}</span>
      <ChevronDown :class="{ 'rotate-180': open }" aria-hidden="true" />
    </button>
    <div v-if="open" class="dropdown">
      <button
        @click="navigate(paths.profile)"
        :aria-current="$route.path === paths.profile ? 'page' : undefined"
      >
        <UserRound aria-hidden="true" />My profile
      </button>
      <button
        @click="navigate(paths.familyLinks)"
        :aria-current="$route.path === paths.familyLinks ? 'page' : undefined"
      >
        <Users aria-hidden="true" />Family links
        <span v-if="incoming.length" aria-hidden="true" class="count">{{
          incoming.length
        }}</span>
      </button>
      <hr v-if="cloud" />
      <button v-if="cloud" :disabled="busy || joining" @click="logout">
        <LogOut aria-hidden="true" />{{ busy ? "Logging out…" : "Log out" }}
      </button>
      <p v-if="error" role="alert">{{ error }}</p>
    </div>
  </div>
</template>

<style scoped>
.dropdown {
  position: absolute;
  right: 0;
  top: calc(100% + 5px);
  z-index: 50;
  background: white;
  width: 208px;
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 6px;
  box-shadow: 0 8px 28px #18304c1c;
}
.dropdown button {
  width: 100%;
  justify-content: flex-start;
  padding: 12px;
}
.dropdown button[aria-current] {
  background: #e5f7f4;
  color: var(--sea);
}
.count {
  margin-left: auto;
  font-size: 12px;
  background: var(--sea);
  color: white;
  padding: 2px 7px;
  border-radius: 999px;
}
.dropdown hr {
  border-color: var(--line);
  margin: 4px 8px;
}
.dropdown p {
  margin: 8px;
}
</style>
