const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number, result: string) =>
  Response.json({ result }, { status, headers });
export async function handleInvitation(
  req: Request,
  env: (key: string) => string | undefined,
  deliver: (
    config: { host: string; user: string; pass: string },
    message: { from: string; to: string; subject: string; text: string },
  ) => Promise<boolean>,
  send: typeof fetch = fetch,
) {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return reply(405, "invalid");
  const authorization = req.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return reply(401, "unauthorized");
  const body = await req.json().catch(() => null);
  const id = body?.invitation;
  if (
    typeof id !== "string" ||
    !/^[-a-f0-9]{36}$/i.test(id) ||
    Object.keys(body).length !== 1
  )
    return reply(400, "invalid");
  const url = env("SUPABASE_URL"),
    apikey = env("SUPABASE_ANON_KEY"),
    host = env("KINWELL_SMTP_HOST"),
    user = env("KINWELL_SMTP_USER"),
    pass = env("KINWELL_SMTP_PASSWORD"),
    from = env("KINWELL_FROM");
  if (!url || !apikey || !host || !user || !pass || !from)
    return reply(503, "unconfigured");
  try {
    // PostgREST verifies the caller JWT and enforces the authenticated RPC grant.
    const reservation = await send(url + "/rest/v1/rpc/reserve_kin_email", {
      method: "POST",
      headers: { authorization, apikey, "Content-Type": "application/json" },
      body: JSON.stringify({ invitation: id }),
      signal: AbortSignal.timeout(5000),
    });
    if (!reservation.ok)
      return reply(reservation.status === 401 ? 401 : 503, "unavailable");
    const to = await reservation.json();
    if (!to) return reply(429, "unavailable");
    if (
      typeof to !== "string" ||
      !/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(to)
    )
      return reply(400, "invalid");
    const accepted = await deliver(
      { host, user, pass },
      {
        from,
        to,
        subject: "Kinwell invitation",
        text: "You have a pending invitation to connect on Kinwell. Visit https://andres10x.github.io/Wellness_2.0/ and sign in or register with this email address. Open Family links to accept or decline. Invitations expire seven days after creation. If you did not expect this invitation, you can ignore it. Use fictional data only.",
      },
    );
    if (accepted) return reply(200, "accepted");
  } catch {
    /* Do not expose email addresses, credentials or provider errors. */
  }
  return reply(502, "unconfirmed");
}
