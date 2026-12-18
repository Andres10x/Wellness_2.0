import { z } from "zod";
import { groups } from "../_shared/recordGuide.ts";
import { digest, type Channel } from "../_shared/credentials.ts";
import { recordBundle } from "./fhir.ts";
import { medicalMcp } from "./medical.ts";

const records = z
  .array(
    z.strictObject({
      group: z.enum(groups),
      name: z.string().min(1).max(70),
      detail: z.string().max(240).optional(),
      procedureDate: z.iso.date().optional(),
    }),
  )
  .min(1)
  .max(50);
type Redeem = (hash: string, channel: Channel) => Promise<unknown>;

const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
function error(
  status: number,
  message: string,
  extra: Record<string, string> = {},
) {
  return Response.json(
    { error: message },
    { status, headers: { ...headers, ...extra } },
  );
}

async function readJson(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) throw Error();
  const bytes = new Uint8Array(16384);
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value.length > bytes.length - size) {
      await reader.cancel();
      throw Error();
    }
    bytes.set(value, size);
    size += value.length;
  }
  const value = JSON.parse(new TextDecoder().decode(bytes.subarray(0, size)));
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error();
  return value;
}

// Server-to-server only. A Supabase login token is never accepted here.
export async function handle(req: Request, redeem: Redeem) {
  const url = new URL(req.url);
  const path = url.pathname.replace(
    /^\/(?:functions\/v1\/)?kinwell-connect(?=\/)/,
    "",
  );
  if (req.headers.has("origin"))
    return error(403, "Browser origins are not supported");
  if (url.search) return error(400, "Query parameters are not allowed");
  const channel =
    path === "/mcp"
      ? "mcp"
      : path === "/v1/records" || path === "/v1/fhir"
        ? "api"
        : null;
  if (!channel) return error(404, "Not found");
  const method = channel === "mcp" ? "POST" : "GET";
  if (req.method !== method)
    return error(405, "Method not allowed", { Allow: method });
  const token = req.headers
    .get("authorization")
    ?.match(/^Bearer (kw_(?:mcp|api)_[0-9a-f]{64})$/i)?.[1];
  const denied = () =>
    error(401, "Invalid or expired access", {
      "WWW-Authenticate": 'Bearer realm="Kinwell"',
    });
  if (!token?.startsWith("kw_" + channel + "_")) return denied();
  let body: unknown;
  if (channel === "mcp") {
    if (
      req.headers.get("content-type")?.split(";")[0].trim() !==
      "application/json"
    )
      return error(415, "Expected JSON");
    try {
      body = await readJson(req);
    } catch {
      return error(400, "Expected one JSON request up to 16 KiB");
    }
  }
  try {
    const result = await redeem(await digest(token), channel);
    if (!result) return denied();
    if (typeof result === "object" && "error" in result) {
      if (result.error === "limited")
        return error(429, "Try again in a minute", { "Retry-After": "60" });
      if (result.error === "changed")
        return error(409, "Records changed. Create a new connection.");
    }
    const entries = records.parse(result);
    if (channel === "mcp") {
      const response = await medicalMcp(req, entries, body);
      const safe = new Headers(response.headers);
      for (const [key, value] of Object.entries(headers)) safe.set(key, value);
      return new Response(response.body, {
        status: response.status,
        headers: safe,
      });
    }
    if (path === "/v1/fhir")
      return Response.json(recordBundle(entries), {
        headers: { ...headers, "Content-Type": "application/fhir+json" },
      });
    return Response.json({ records: entries }, { headers });
  } catch {
    return error(503, "Record service unavailable");
  }
}
