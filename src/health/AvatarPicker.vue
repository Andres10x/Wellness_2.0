<script setup lang="ts">
import { ref } from "vue";
import { Camera, Check } from "lucide-vue-next";
import { portrait, type Member } from "./data";

defineProps<{ id: string }>();
const avatar = defineModel<Member["avatar"]>();
const busy = defineModel<boolean>("busy", { required: true });
const input = ref<HTMLInputElement>();
const error = ref("");
function select(value?: Member["avatar"]) {
  error.value = "";
  avatar.value = value;
}
async function upload() {
  const file = input.value?.files?.[0];
  if (!file) return;
  input.value!.value = "";
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  ) {
    error.value = "Choose a JPG, PNG or WebP file up to 10 MB.";
    return;
  }
  busy.value = true;
  error.value = "";
  try {
    const image = await createImageBitmap(file);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 160;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#e0f2f1";
      ctx.fillRect(0, 0, 160, 160);
      const side = Math.min(image.width, image.height);
      ctx.drawImage(
        image,
        (image.width - side) / 2,
        (image.height - side) / 2,
        side,
        side,
        0,
        0,
        160,
        160,
      );
      // Re-encode only the cropped pixels, excluding original photo metadata.
      const photo = canvas.toDataURL("image/jpeg", 0.82);
      if (!photo.startsWith("data:image/jpeg;base64,") || photo.length > 40000)
        throw Error();
      select(photo);
    } finally {
      image.close();
    }
  } catch {
    error.value = "Could not read this image. Try another picture.";
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <section aria-label="Profile picture" class="mt-4">
    <div class="flex items-center gap-4">
      <img
        class="preview"
        :src="portrait(id, avatar)"
        alt="Profile picture preview"
      />
      <div>
        <input
          hidden
          type="file"
          accept="image/jpeg,image/png,image/webp"
          ref="input"
          aria-label="Picture file"
          @change="upload"
        />
        <div class="flex items-center">
          <button
            type="button"
            class="secondary"
            :disabled="busy"
            @click="input?.click()"
          >
            <Camera />{{ busy ? "Preparing…" : "Upload photo" }}
          </button>
          <button
            type="button"
            v-if="avatar"
            :disabled="busy"
            @click="select()"
          >
            Reset
          </button>
        </div>
        <p class="text-xs mt-1">JPG, PNG or WebP · Up to 10 MB</p>
      </div>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <div class="options">
      <button
        type="button"
        v-for="n in 8"
        :key="n"
        :aria-label="'Avatar ' + n"
        :aria-pressed="avatar === n"
        :disabled="busy"
        @click="select(n)"
      >
        <img :src="portrait(id, n)" alt="" /><Check
          v-if="avatar === n"
          aria-hidden="true"
        />
      </button>
    </div>
  </section>
</template>
<style scoped>
input[hidden] {
  display: none;
}
.preview {
  width: 62px;
  height: 62px;
  flex: none;
}
.options {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 4px;
  margin-top: 12px;
}
.options button {
  position: relative;
  padding: 2px;
  border: 2px solid transparent;
  border-radius: 50%;
  aspect-ratio: 1;
  min-width: 0;
}
.options img {
  width: 100%;
  height: auto;
}
.options button[aria-pressed="true"] {
  border-color: var(--sea);
}
.options svg {
  position: absolute;
  bottom: -2px;
  right: -2px;
  background: var(--sea);
  color: white;
  border-radius: 50%;
  padding: 2px;
  width: 15px;
  height: 15px;
}
@media (max-width: 440px) {
  .options {
    grid-template-columns: repeat(4, 46px);
    justify-content: space-around;
  }
  .preview {
    width: 48px;
    height: 48px;
  }
}
</style>
