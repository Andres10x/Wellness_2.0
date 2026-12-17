import test from "node:test";
import assert from "node:assert/strict";
import { handleInvitation } from "../supabase/functions/family-invitation/handler.ts";

test("invitation mail uses the caller's reservation, fixed message and SMTP acceptance", async () => {
  const invitation = crypto.randomUUID();
  const request = (extra = {}) =>
    new Request("https://example.invalid", {
      method: "POST",
      headers: { authorization: "Bearer test" },
      body: JSON.stringify({ invitation, ...extra }),
    });
  let sends = 0;
  let reserved: string | null = null;
  const send: typeof fetch = async (url, init) => {
    const headers = new Headers(init?.headers);
    const body = JSON.parse(String(init?.body));
    if (String(url).endsWith("/reserve_kin_email")) {
      assert.equal(headers.get("authorization"), "Bearer test");
      assert.deepEqual(body, { invitation });
      return Response.json(reserved);
    }
    throw Error("Unexpected endpoint");
  };
  const deliver = async (
    _config: unknown,
    message: { to: string; text: string },
  ) => {
    assert.equal(message.to, "relative@example.com");
    assert.ok(!message.text.includes(invitation));
    return ++sends > 1;
  };
  const run = (extra = {}) =>
    handleInvitation(request(extra), (k) => k, deliver, send);
  assert.equal(
    (await handleInvitation(request(), () => undefined, deliver, send)).status,
    503,
  );
  assert.equal((await run({ to: "untrusted@example.com" })).status, 400);
  assert.equal((await run()).status, 429);
  assert.equal(sends, 0);
  reserved = "one@example.com,two@example.com";
  assert.equal((await run()).status, 400);
  reserved = "relative@example.com";
  assert.equal((await run()).status, 502);
  assert.equal((await run()).status, 200);
  assert.equal(sends, 2);
});
