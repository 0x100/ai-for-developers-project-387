import assert from "node:assert/strict";
import { once } from "node:events";
import type { TestContext } from "node:test";
import { createApp } from "../server/app.ts";
import { apiRequest } from "./contract.ts";

export async function startServer(t: TestContext, server = createApp()) {
  server.listen(0, "127.0.0.1");
  t.after(() => server[Symbol.asyncDispose]());
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return `http://127.0.0.1:${address.port}`;
}

export function postJson(url: string, body: unknown) {
  return apiRequest(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
