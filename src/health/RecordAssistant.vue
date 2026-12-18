<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";
import { ArrowUp, BookOpen, LockKeyhole, Sparkles, X } from "lucide-vue-next";
import {
  answerQuestion,
  notesPrompt,
  overview,
  unknownMessage,
  visitPrompt,
  type RecordText,
} from "../../supabase/functions/_shared/recordGuide";
import { deviceAvailability, explainOnDevice } from "./deviceGuide";

const props = defineProps<{ person: string; record: RecordText }>();
const emit = defineEmits(["close"]);
const dialog = ref<HTMLDialogElement>();
const response = ref<HTMLElement>();
const question = ref("");
const answer = ref<{ question: string; lines: string[]; ai?: boolean }>();
const summary = computed(() => overview(props.record));
const availability =
  ref<Awaited<ReturnType<typeof deviceAvailability>>>("unavailable");
const pending = ref(false);
let request: AbortController | undefined;
const simplify = "Explain this record in simpler words";

onMounted(async () => {
  dialog.value?.showModal();
  availability.value = await deviceAvailability();
});
onUnmounted(() => request?.abort());

function display(title: string, lines: string[], ai = false) {
  answer.value = { question: title, lines, ai };
  void nextTick(() => response.value?.scrollIntoView({ block: "nearest" }));
}

async function ask(input: string, useModel = false) {
  const title = input.trim();
  if (!title || pending.value) return;
  if (input === question.value) question.value = "";
  const local = useModel ? undefined : answerQuestion(props.record, title);
  if (local) return display(title, local);
  if (!useModel && availability.value !== "available")
    return display(title, [unknownMessage]);

  const controller = new AbortController();
  request = controller;
  pending.value = true;
  answer.value = undefined;
  const signal = AbortSignal.any([
    controller.signal,
    AbortSignal.timeout(availability.value === "available" ? 30000 : 300000),
  ]);
  try {
    const result = await explainOnDevice(props.record, title, signal);
    if (controller.signal.aborted) return;
    availability.value = "available";
    display(title, [result || unknownMessage], !!result);
  } catch {
    if (!controller.signal.aborted)
      display(title, [
        "On-device AI couldn’t finish. The built-in definitions and visit questions are still available.",
      ]);
  } finally {
    if (request === controller) pending.value = false;
  }
}
function cancel() {
  request?.abort();
  pending.value = false;
}
</script>

<template>
  <dialog
    ref="dialog"
    aria-labelledby="assistant-heading"
    @close="emit('close')"
  >
    <div class="heading">
      <BookOpen aria-hidden="true" />
      <h2 id="assistant-heading">My record assistant</h2>
      <button aria-label="Close assistant" autofocus @click="dialog?.close()">
        <X />
      </button>
    </div>
    <div class="reading">
      <h3>{{ record.name }}</h3>
      <p>
        {{ person }} · {{ record.group
        }}{{ record.procedureDate ? " · " + record.procedureDate : "" }}
      </p>
      <div v-if="record.detail" class="original">
        <b>Original note</b>
        <p>{{ record.detail }}</p>
      </div>
      <div class="summary">
        <b>In plain language</b>
        <p v-for="line in summary" :key="line">{{ line }}</p>
      </div>
      <div role="status" aria-live="polite" aria-atomic="true">
        <div v-if="answer" ref="response" class="response">
          <b>{{ answer.question }}</b>
          <p v-for="line in answer.lines" :key="line">{{ line }}</p>
          <small v-if="answer.ai"
            >On-device AI can make mistakes. Check with a clinician.</small
          >
        </div>
        <div v-if="pending" class="working">
          {{
            availability === "available"
              ? "Explaining on this device…"
              : "Preparing browser AI…"
          }}
          <button @click="cancel">Cancel</button>
        </div>
      </div>
      <div class="prompts">
        <button
          v-if="record.detail"
          :disabled="pending"
          @click="ask(notesPrompt)"
        >
          {{ notesPrompt }}
        </button>
        <button :disabled="pending" @click="ask(visitPrompt)">
          {{ visitPrompt }}
        </button>
        <button
          v-if="availability !== 'unavailable'"
          :disabled="pending"
          @click="ask(simplify, true)"
        >
          <Sparkles aria-hidden="true" />{{
            availability === "available"
              ? "Simplify with AI"
              : availability === "downloading"
                ? "Finish setting up AI"
                : "Download AI and explain"
          }}
        </button>
      </div>
      <p v-if="availability === 'downloadable'">
        Optional browser AI may download several GB. You can use the built-in
        guide without it.
      </p>
    </div>
    <form @submit.prevent="ask(question)">
      <div class="composer">
        <input
          v-model="question"
          aria-label="Ask about a medical term"
          placeholder="Ask about a medical term…"
          maxlength="160"
          autocomplete="off"
          spellcheck="false"
          required
        />
        <button
          class="primary"
          aria-label="Ask assistant"
          :disabled="pending || !question.trim()"
        >
          <ArrowUp />
        </button>
      </div>
      <p class="privacy">
        <LockKeyhole aria-hidden="true" />
        <span
          >Answers stay on this device.
          {{
            availability === "available"
              ? "Your browser’s AI helps with unfamiliar wording. "
              : ""
          }}For understanding terms only. Use fictional information.</span
        >
      </p>
    </form>
  </dialog>
</template>

<style scoped>
dialog {
  width: min(94vw, 540px);
  padding: 0;
  max-height: 92dvh;
  overflow: hidden;
}
dialog[open] {
  display: flex;
  flex-direction: column;
}
.heading,
.composer,
.working,
.prompts,
.privacy {
  display: flex;
  align-items: center;
  gap: 10px;
}
.heading {
  border-bottom: 1px solid var(--line);
  padding: 14px 20px 14px 24px;
}
.heading > svg {
  color: var(--sea);
  width: 22px;
  height: 22px;
}
.heading button {
  margin-left: auto;
}
.reading {
  overflow: auto;
  padding: 18px 24px;
  overflow-wrap: anywhere;
}
h3 {
  font-size: 21px;
  margin: 0;
}
.original {
  margin: 16px 0;
  font-size: 13px;
}
.original p {
  white-space: pre-wrap;
}
.summary,
.response {
  margin: 16px 0;
  border-radius: 12px;
  padding: 16px;
}
.summary {
  background: #eaf8f6;
}
.summary b {
  color: #00675f;
}
.response {
  background: #f3f6fb;
}
.summary p,
.response p {
  font-size: 14px;
  line-height: 1.55;
  margin-top: 7px;
  color: #213b51;
}
.response small {
  font-size: 12px;
  margin-top: 8px;
  color: #4a617a;
}
.prompts {
  flex-wrap: wrap;
  gap: 8px;
}
.prompts button {
  border: 1px solid #bad5d6;
  color: #006a64;
  font-size: 13px;
  gap: 6px;
}
.working {
  justify-content: space-between;
  margin-bottom: 12px;
}
form {
  border-top: 1px solid var(--line);
  padding: 16px 24px;
}
.composer {
  gap: 8px;
}
.composer input {
  min-width: 0;
}
.primary {
  padding: 12px;
}
button:disabled {
  opacity: 0.55;
  cursor: default;
}
.privacy {
  font-size: 12px;
  align-items: flex-start;
  margin-top: 10px;
  gap: 6px;
}
.privacy svg {
  width: 14px;
  height: 14px;
  margin-top: 1px;
}
@media (max-width: 540px), (max-height: 550px) {
  .heading {
    padding: 10px 12px 10px 16px;
  }
  .heading h2 {
    font-size: 17px;
  }
  .reading,
  form {
    padding: 14px 16px;
  }
  .summary,
  .response {
    padding: 13px;
  }
  .composer input {
    font-size: 16px;
  }
}
@media (max-height: 550px) {
  dialog[open] {
    display: block;
    overflow: auto;
  }
}
</style>
