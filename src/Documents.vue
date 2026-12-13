<script setup lang="ts">
import { ref, onMounted } from "vue";
import { cloud, owner } from "./cloud";
const bucket = cloud!.storage.from("wellness-docs");
const folder = owner.value;
const files = ref<string[]>([]),
  message = ref("");
async function list() {
  const { data, error } = await bucket.list(folder);
  if (error) message.value = "Cannot list documents";
  files.value = data?.map((f) => f.name) ?? [];
}
onMounted(list);
async function upload(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const extension = (
    {
      "application/pdf": "pdf",
      "image/jpeg": "jpg",
      "image/png": "png",
    } as Record<string, string>
  )[file.type];
  if (!extension || file.size > 10485760) {
    message.value = "Choose a PDF, JPEG or PNG up to 10 MB";
    return;
  }
  const { error } = await bucket.upload(
    folder + "/" + crypto.randomUUID() + "." + extension,
    file,
  );
  message.value = error ? "Upload failed" : "Uploaded";
  input.value = "";
  await list();
}
async function download(name: string) {
  const { data, error } = await bucket.download(folder + "/" + name);
  if (error) {
    message.value = "Download failed";
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(data);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
async function remove(name: string) {
  if (!confirm("Delete this document?")) return;
  const { error } = await bucket.remove([folder + "/" + name]);
  if (error) message.value = "Delete failed";
  await list();
}
</script>
<template>
  <details>
    <summary>Private documents</summary>
    <input
      type="file"
      accept="image/png,image/jpeg,application/pdf"
      class="max-w-full"
      @change="upload"
    />
    <p>{{ message }}</p>
    <div class="flex" v-for="file in files" :key="file">
      <button @click="download(file)">
        {{ file.slice(0, 8) }}.{{ file.split(".").pop() }}</button
      ><button class="danger" @click="remove(file)">Delete</button>
    </div>
  </details>
</template>
