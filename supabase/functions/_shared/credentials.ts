import type { RecordText } from "./recordGuide.ts";

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

export type Channel = "mcp" | "api";
export function issueToken(channel: Channel) {
  return (
    "kw_" + channel + "_" + hex(crypto.getRandomValues(new Uint8Array(32)))
  );
}
export async function digest(value: string) {
  return hex(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  );
}
// Match the exact user-selected projection, including the zero-based
// ordinal, so editing or replacing an entry cannot silently extend a grant.
export function recordFingerprint(
  record: RecordText,
  index: number,
  notes: boolean,
) {
  const fields = [
    String(index),
    record.group,
    record.name,
    record.group === "Procedures" ? (record.procedureDate ?? "") : "",
    notes ? record.detail : "",
  ];
  if (fields.some((field) => field.includes("\0")))
    throw Error("Invalid record");
  return digest(fields.join("\0"));
}
