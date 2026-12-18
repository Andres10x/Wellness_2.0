import { cloud, owner } from "../cloud";
import { demo } from "./connections";
import { z } from "zod";

export const attachment = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(160),
  format: z.enum(["pdf", "jpg", "png"]),
});
export type Attachment = z.infer<typeof attachment>;
// Keep the original bucket and IndexedDB names so existing files stay accessible.
const bucket = cloud?.storage.from("procedure-documents");

function path(file: Attachment) {
  if (!owner.value) throw Error("Sign in to access documents.");
  return owner.value + "/" + file.id + "." + file.format;
}

// The fictional demo has no account or cloud storage. Scope blobs to its active persona.
function localFile(id: string, action: "get" | "add" | "delete", file?: File) {
  return new Promise<Blob | undefined>((resolve, reject) => {
    const open = indexedDB.open("kinwell.procedures", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("files");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(
        "files",
        action === "get" ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("files");
      const key = [demo, id];
      const read = action === "get" ? store.get(key) : undefined;
      if (action === "add") store.add(file, key);
      if (action === "delete") store.delete(key);
      tx.oncomplete = () => resolve(read?.result);
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  });
}

export async function attachFile(file: File): Promise<Attachment> {
  if (!file.size || file.size > 5242880)
    throw Error("Choose a non-empty file up to 5 MB.");
  const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const starts = (...bytes: number[]) =>
    bytes.every((byte, i) => header[i] === byte);
  const format =
    file.type === "application/pdf" && starts(37, 80, 68, 70, 45)
      ? "pdf"
      : file.type === "image/jpeg" && starts(255, 216, 255)
        ? "jpg"
        : file.type === "image/png" && starts(137, 80, 78, 71, 13, 10, 26, 10)
          ? "png"
          : null;
  if (!format)
    throw Error("Choose a PDF, JPEG or PNG with matching file contents.");
  const doc = attachment.parse({
    id: crypto.randomUUID(),
    name: file.name.slice(0, 160),
    format,
  });
  try {
    if (bucket) {
      const { error } = await bucket.upload(path(doc), file, { upsert: false });
      if (error) throw error;
    } else await localFile(doc.id, "add", file);
  } catch {
    throw Error(
      "Upload failed. Check your connection or storage and try again.",
    );
  }
  return doc;
}

export async function downloadFile(doc: Attachment) {
  const blob = bucket
    ? (await bucket.download(path(doc))).data
    : await localFile(doc.id, "get");
  if (!blob) throw Error("Document unavailable");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "record-" + doc.id.slice(0, 8) + "." + doc.format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

export async function deleteFile(doc: Attachment) {
  if (!bucket) return localFile(doc.id, "delete");
  const { error } = await bucket.remove([path(doc)]);
  if (error) throw error;
}
