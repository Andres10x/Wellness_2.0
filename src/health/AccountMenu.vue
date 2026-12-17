<script setup lang="ts">
import { useRouter } from "vue-router";
import { ref, onUnmounted } from "vue";
import { ChevronDown, LogOut, UserRound } from "lucide-vue-next";
import { cloud } from "../cloud";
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
function profile() {
  close();
  h.panel = false;
  void router.push("/profile");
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
      :aria-label="cloud ? 'Account menu' : 'My profile'"
      :aria-expanded="cloud ? open : undefined"
      @click="cloud ? (open = !open) : profile()"
    >
      <img
        :src="portrait('7', h.data.members.find((m) => m.id === '7')?.avatar)"
        alt=""
      />
      <span class="truncate max-w-48">{{
        h.data.members.find((m) => m.id === "7")?.name
      }}</span>
      <ChevronDown
        v-if="cloud"
        :class="{ 'rotate-180': open }"
        aria-hidden="true"
      />
    </button>
    <div v-if="open" class="dropdown">
      <button @click="profile">
        <UserRound aria-hidden="true" />My profile
      </button>
      <hr />
      <button :disabled="busy" @click="logout">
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
  width: 190px;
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
.dropdown hr {
  border-color: var(--line);
  margin: 4px 8px;
}
.dropdown p {
  margin: 8px;
}
</style>
