import { test } from "node:test";
import assert from "node:assert/strict";
import { startServer } from "./http.ts";

test("главная страница отвечает HTML", async t => {
  const baseURL = await startServer(t);
  const response = await fetch(`${baseURL}/`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type")!, /text\/html/);
  assert.match(await response.text(), /Созвон/);
});
