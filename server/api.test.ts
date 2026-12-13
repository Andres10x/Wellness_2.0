import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "./app.ts";
import { initial } from "../shared/model.ts";
test("validates connections, persists edits and rejects stale writes", async (t) => {
  const server = createApp(":memory:").listen(0, "127.0.0.1");
  t.after(() => {
    server.close();
  });
  await once(server, "listening");
  const addr = server.address();
  assert(addr && typeof addr === "object");
  const url = "http://127.0.0.1:" + addr.port + "/api/workflows/default";
  const put = (data: unknown) =>
    fetch(url, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(data),
    });
  assert.equal((await put({ ...initial, nodes: [] })).status, 400);
  const edited = { ...initial, name: "New workflow" };
  assert.equal((await put(edited)).status, 200);
  assert.equal((await put(initial)).status, 409);
  assert.deepEqual(await (await fetch(url)).json(), { ...edited, version: 1 });
});
