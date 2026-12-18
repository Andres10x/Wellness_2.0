import { handle } from "./handler.ts";

// Only the fixed redemption RPC is callable through this adapter. Never
// forward client headers, URLs or credentials to the service-role client.
Deno.serve((request: Request) =>
  handle(request, async (hash, channel) => {
    const url = Deno.env.get("SUPABASE_URL");
    const key =
      JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default ??
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) throw Error();
    const response = await fetch(url + "/rest/v1/rpc/kin_record_access", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: {
        "Content-Type": "application/json",
        apikey: key,
        ...(key.startsWith("sb_secret_")
          ? {}
          : { Authorization: "Bearer " + key }),
      },
      body: JSON.stringify({ token_hash: hash, purpose: channel }),
    });
    if (!response.ok) throw Error();
    return response.json();
  }),
);
