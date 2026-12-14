import { createClient } from "@supabase/supabase-js";
import { ref } from "vue";
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } =
  import.meta.env;
if (Boolean(url) !== Boolean(key))
  throw Error("Incomplete Supabase configuration");
export const expiredLink =
  new URLSearchParams(location.hash.slice(1)).get("error_code") ===
  "otp_expired";
if (expiredLink)
  history.replaceState(history.state, "", location.pathname + location.search);
export const cloud = url ? createClient(url, key) : null;
export const owner = ref("");
export const ready = ref(!cloud);
cloud?.auth.onAuthStateChange((_, session) => {
  if (owner.value && owner.value !== session?.user.id) {
    location.reload();
    return;
  }
  owner.value = session?.user.id ?? "";
  ready.value = true;
});
type Kind = "family" | "workflow";
export async function readRecord<T extends { version: number }>(
  kind: Kind,
  initial: T,
) {
  if (!cloud) return initial;
  const { data } = await cloud
    .from("wellness_records")
    .select("body,version")
    .eq("owner", owner.value)
    .eq("kind", kind)
    .maybeSingle()
    .throwOnError();
  return data ? { ...data.body, version: data.version } : initial;
}
export async function writeRecord(kind: Kind, body: { version: number }) {
  if (!cloud) throw Error();
  const version = body.version + 1;
  const table = cloud.from("wellness_records");
  const query = body.version
    ? table
        .update({ body, version })
        .eq("owner", owner.value)
        .eq("kind", kind)
        .eq("version", body.version)
    : table.insert({ owner: owner.value, kind, body, version });
  const { data, error } = await query.select("version").maybeSingle();
  if (error && error.code !== "23505") throw error;
  return data?.version ?? null;
}
