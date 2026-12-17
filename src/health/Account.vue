<script setup lang="ts">
import { localDay } from "./dates";
import { ref, watch } from "vue";
import Home from "./Home.vue";
import { cloud, ready, owner, expiredLink } from "../cloud";
import { email, links, notice, sync, working } from "./connections";
import {
  acceptAndImport,
  incoming,
  invitationScope,
  linkedRelative,
} from "./invitations";
import { useHealth } from "./data";
const h = useHealth();
const chosen = ref<string[]>([]);
// Accepted links already carry the stable member ID for this account.
watch(links, (list) => {
  if (!h.data.members.some((m) => m.id === "7")) return;
  const members = [...h.data.members];
  for (const link of list) {
    const id = link.member;
    if (link.state !== "Connected" || !id || members.some((m) => m.id === id))
      continue;
    members.push(linkedRelative(id));
  }
  if (members.length !== h.data.members.length)
    void h.save({ ...h.data, members });
});
const loaded = ref(false),
  setup = ref(false),
  busy = ref(false);
const login = ref(""),
  password = ref(""),
  message = ref(
    expiredLink
      ? "This confirmation link expired or was already used. Try signing in or request a new email."
      : "",
  ),
  register = ref(false),
  name = ref(""),
  birthDate = ref("");
watch(
  [ready, owner],
  async () => {
    if (!ready.value) return;
    if (cloud) {
      if (!owner.value) return;
      try {
        const { data, error } = await cloud.auth.getUser();
        if (error || !data.user?.email_confirmed_at || !data.user.email)
          throw Error();
        email.value = data.user.email;
        if (!(await h.load())) {
          // Invitations are matched server-side to the confirmed account,
          // even before it has a tree. No invitation is accepted by listing it.
          setup.value = true;
          await sync();
          return;
        }
      } catch {
        message.value =
          "Cannot load your verified account. Check the database setup and refresh.";
        return;
      }
    }
    loaded.value = true;
    await sync();
  },
  { immediate: true },
);
const emailRedirectTo = new URL(import.meta.env.BASE_URL, location.origin).href;
const emailField = ref<HTMLInputElement>();
async function resend() {
  if (!cloud || busy.value || !emailField.value?.reportValidity()) return;
  busy.value = true;
  message.value = "";
  try {
    const { error } = await cloud.auth.resend({
      type: "signup",
      email: login.value.trim(),
      options: { emailRedirectTo },
    });
    if (error) throw error;
    message.value =
      "If your account needs confirmation, open the newest email link once. Already confirmed? Sign in.";
  } catch {
    message.value =
      "Could not resend. Check your email address and wait a minute before trying again.";
  } finally {
    busy.value = false;
  }
}
async function submit() {
  if (!cloud || busy.value || working.value) return;
  busy.value = true;
  message.value = "";
  try {
    if (setup.value) {
      if (
        !(await h.save({
          members: [
            {
              id: "7",
              role: "You",
              name: name.value,
              birthDate: birthDate.value,
              entries: [],
              parents: [],
            },
          ],
          tasks: [],
        }))
      ) {
        message.value = h.error;
        return;
      }
      const invitations = [...chosen.value];
      let failed = false;
      for (const id of invitations) {
        if (!(await acceptAndImport(id))) failed = true;
      }
      // Also restore existing connections and catch invitations received
      // while the new profile was being filled in.
      await sync();
      if (failed)
        notice.value =
          "Some invitations could not be confirmed. Review Family links to retry.";
      loaded.value = true;
      return;
    }
    const credentials = { email: login.value.trim(), password: password.value };
    const result = register.value
      ? await cloud.auth.signUp({
          ...credentials,
          options: { emailRedirectTo },
        })
      : await cloud.auth.signInWithPassword(credentials);
    if (result.error?.code === "email_not_confirmed") {
      message.value =
        "Confirm your email first. You can request a new confirmation.";
      return;
    }
    if (result.error) throw result.error;
    if (register.value && !result.data.session) {
      message.value = "Check your inbox to confirm your email, then sign in.";
      register.value = false;
    }
    password.value = "";
  } catch {
    message.value =
      "Could not continue. Check your email, password and confirmation status.";
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <Home v-if="loaded" />
  <form
    v-else-if="ready"
    class="mx-auto mt-16 max-w-md p-6"
    @submit.prevent="submit"
  >
    <h1>Kinwell</h1>
    <p>Family connections · Use fictional health information only.</p>
    <template v-if="setup"
      ><label
        >Your display name<input
          required
          maxlength="45"
          v-model.trim="name" /></label
      ><label
        >Date of birth<input
          type="date"
          required
          min="0001-01-01"
          :max="localDay()"
          v-model="birthDate"
      /></label>
      <section v-if="incoming.length" class="my-5 rounded-xl bg-teal-50 p-4">
        <h2>Family invitations</h2>
        <p class="wrap-anywhere">
          Sent to {{ email }}. Choose which invitations to accept. Shared
          relatives will appear in your tree automatically.
        </p>
        <label
          class="choice items-start"
          v-for="invite in incoming"
          :key="invite.id"
        >
          <input
            type="checkbox"
            class="shrink-0"
            v-model="chosen"
            :value="invite.id"
            :disabled="busy || working"
          />
          <span class="wrap-anywhere"
            >Accept invitation from <b>{{ invite.email }}</b>
            <span class="block text-sm text-slate-600"
              >{{ invitationScope(invite.access) }} · {{ invite.access.role
              }}{{
                invite.access.medical ? " · Includes medical records" : ""
              }}</span
            >
          </span>
        </label>
        <p>
          Unchecked invitations stay in Family links. Your own tree stays
          private.
        </p>
      </section>
      <p v-if="working && !busy" role="status">
        Checking for family invitations…
      </p>
      <p v-if="notice" role="alert">{{ notice }}</p>
      <button class="primary" :disabled="busy || working">
        {{
          busy
            ? "Starting your tree…"
            : chosen.length
              ? "Start my tree and accept"
              : "Start my tree"
        }}
      </button>
    </template>
    <template v-else-if="!owner">
      <label
        >Email<input
          ref="emailField"
          type="email"
          autocomplete="email"
          required
          v-model="login"
      /></label>
      <label
        >Password<input
          type="password"
          :autocomplete="register ? 'new-password' : 'current-password'"
          minlength="8"
          required
          v-model="password"
      /></label>
      <button class="primary w-full" :disabled="busy">
        {{ register ? "Create account" : "Sign in" }}
      </button>
      <button
        v-if="!register"
        type="button"
        class="w-full"
        :disabled="busy"
        @click="resend"
      >
        Resend confirmation email
      </button>
      <button
        type="button"
        class="w-full"
        :disabled="busy"
        @click="
          register = !register;
          message = '';
        "
      >
        {{ register ? "Already registered? Sign in" : "Create an account" }}
      </button>
    </template>
    <p role="status">
      {{ message || (owner && !setup ? "Loading your tree…" : "") }}
    </p>
    <button
      v-if="owner"
      :disabled="busy"
      type="button"
      @click="cloud?.auth.signOut({ scope: 'local' })"
    >
      Sign out
    </button>
  </form>
</template>
