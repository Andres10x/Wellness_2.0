<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { links, sync, working } from "./connections";
import { useHealth, type Member } from "./data";

const props = defineProps<{ member: Member }>();
const emit = defineEmits(["close"]);
const h = useHealth();
const dialog = ref<HTMLDialogElement>();
const cancel = ref<HTMLButtonElement>();
const busy = ref(false);
const message = ref("");
const link = computed(() =>
  links.value.find((l) => l.member === props.member.id),
);
const pendingInvite = computed(() => link.value?.state === "Pending");
const files = computed(
  () => props.member.entries.filter((e) => e.document).length,
);
const children = computed(
  () =>
    h.data.members.filter(
      (m) =>
        m.parents.includes(props.member.id) ||
        m.momId === props.member.id ||
        m.dadId === props.member.id,
    ).length,
);

onMounted(() => dialog.value?.showModal());
const removeGuard = useRouter().beforeEach(() => !busy.value);
onBeforeUnmount(removeGuard);

async function confirmAction(event: MouseEvent) {
  // A double-click on Disconnect must not confirm the next screen.
  if (event.detail > 1 || busy.value || working.value) return;
  const id = props.member.id;
  const expected = link.value;
  busy.value = true;
  message.value = "";
  try {
    // A pending invitation can be accepted in another session. Never act on
    // a different link or silently change the action the user confirmed.
    if (!(await sync("check"))) {
      message.value =
        "Couldn’t verify Family links. Check your connection and try again.";
      return;
    }
    if (
      expected?.id !== link.value?.id ||
      expected?.state !== link.value?.state ||
      expected?.email !== link.value?.email
    ) {
      message.value =
        "Family links changed. Review the details before continuing.";
      return;
    }
    if (!(await h.flush()) || h.selected !== id) {
      message.value =
        "Couldn’t save your tree. Resolve any pending changes first.";
      return;
    }
    if (expected) {
      if (!(await sync("remove", "", "", expected.id))) {
        message.value =
          "Couldn’t confirm the link was removed. Check Family links before retrying.";
      }
      // Disconnecting is a separate explicit action. Keep the local profile
      // until the user confirms deletion on the next screen.
      return;
    }
    if (!(await h.deleteMember(id))) {
      message.value =
        h.error ||
        "Couldn’t delete this member. Refresh the tree and try again.";
    }
  } finally {
    busy.value = false;
    await nextTick();
    cancel.value?.focus();
  }
}
</script>

<template>
  <dialog
    ref="dialog"
    aria-labelledby="delete-heading"
    aria-describedby="delete-summary"
    @cancel.prevent="!busy && dialog?.close()"
    @close="emit('close')"
  >
    <h2 id="delete-heading">
      {{ link ? "Remove family link first?" : "Delete family member?" }}
    </h2>
    <div id="delete-summary">
      <h3>{{ member.name }} · {{ member.role }}</h3>
      <template v-if="link">
        <p v-if="pendingInvite">
          Cancel the pending invitation to <b>{{ link.email }}</b> before
          deleting this profile.
        </p>
        <p v-else>
          Disconnect from <b>{{ link.email }}</b> to stop sharing through this
          link. Profiles visible only through the link will leave your tree.
        </p>
        <p>
          This person’s profile will stay in your tree until you confirm
          deletion separately.
        </p>
      </template>
      <template v-else>
        <p>
          This will permanently delete this profile from your tree, including
          its medical records and attached files.
        </p>
        <p v-if="member.entries.length" class="summary">
          {{ member.entries.length }}
          {{ member.entries.length === 1 ? "record" : "records" }} · {{ files }}
          {{ files === 1 ? "file" : "files" }}
        </p>
        <p v-if="children">
          {{
            children === 1 ? "One profile lists" : children + " profiles list"
          }}
          this person as a parent. Only the parent link will be removed.
        </p>
        <p>
          Other people’s accounts and saved profiles are unaffected. This cannot
          be undone.
        </p>
      </template>
    </div>
    <p v-if="message" role="alert">{{ message }}</p>
    <div class="actions">
      <button autofocus ref="cancel" :disabled="busy" @click="dialog?.close()">
        Cancel
      </button>
      <button
        class="confirm"
        :disabled="busy || working"
        @click="confirmAction"
      >
        {{
          busy
            ? "Please wait…"
            : !link
              ? "Delete member"
              : pendingInvite
                ? "Cancel invitation"
                : "Disconnect"
        }}
      </button>
    </div>
  </dialog>
</template>

<style scoped>
dialog {
  overflow-wrap: anywhere;
}
h3 {
  margin: 16px 0 8px;
}
p {
  margin-top: 10px;
  font-size: 14px;
}
.summary {
  color: inherit;
  font-weight: 600;
}
.actions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 22px;
}
button {
  min-height: 44px;
  padding: 10px 16px;
}
.confirm {
  background: #a32c3a;
  color: white;
}
.confirm:hover {
  background: #852330;
}
button:disabled {
  opacity: 0.6;
}
</style>
