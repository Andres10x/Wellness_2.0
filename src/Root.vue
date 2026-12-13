<script setup lang="ts">
import { ref, defineAsyncComponent } from "vue";
import { cloud, owner, ready } from "./cloud";
import { Capacitor } from "@capacitor/core";
const Family = defineAsyncComponent(() => import("./Family.vue"));
const Workflow = defineAsyncComponent(() => import("./App.vue"));
const mobileDemo = Capacitor.isNativePlatform() && !cloud;
const family = ref(location.hash === "#family" || mobileDemo);
window.addEventListener(
  "hashchange",
  () => (family.value = location.hash === "#family" || mobileDemo),
);
const email = ref(""),
  password = ref(""),
  message = ref("");
async function login(signup: boolean) {
  const credentials = { email: email.value, password: password.value };
  try {
    const { error } = signup
      ? await cloud!.auth.signUp(credentials)
      : await cloud!.auth.signInWithPassword(credentials);
    message.value = error
      ? error.message
      : "Check your email for confirmation.";
    password.value = "";
  } catch {
    message.value = "Connection failed";
  }
}
</script>
<template>
  <div v-if="!ready">Loading…</div>
  <form
    v-else-if="cloud && !owner"
    class="mx-auto mt-24 max-w-sm"
    @submit.prevent="login(false)"
  >
    <h1>Wellness</h1>
    <label>Email<input required type="email" v-model="email" /></label>
    <label>Password<input required type="password" v-model="password" /></label>
    <button class="primary">Sign in</button
    ><button type="button" @click="login(true)">Create account</button
    >{{ message }}
  </form>
  <KeepAlive v-else
    ><Family
      v-if="family"
      :key="'family' + owner"
      :mobile-demo="mobileDemo" /><Workflow v-else :key="'workflow' + owner"
  /></KeepAlive>
</template>
