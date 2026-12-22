import assert from "node:assert/strict";
import { test } from "node:test";
import { plan, inspect } from "./audit.mjs";

const missing = { status: 200, descriptionLength: 0 };

test("повторная находка с другим текстом агента не создаёт вторую задачу", () => {
  const first = plan(missing, []);
  assert.match(first.title, /описание/);
  const issue = {
    user: { login: "github-actions[bot]" },
    html_url: "https://github.com/owner/repo/issues/9",
    body: first.body + "Вывод агента",
  };
  assert.deepEqual(plan(missing, [issue]), { existing: issue.html_url });
});

test("нет данных, пустое описание и успешная проверка не смешиваются", () => {
  const unavailable = plan({ status: 503, descriptionLength: null }, []);
  const clear = plan({ status: 200, descriptionLength: 78 }, []);
  assert.match(unavailable.title, /нет данных/i);
  assert.match(clear.title, /журнал/i);
  const journal = { ...clear, author_association: "OWNER", html_url: "https://github.com/owner/repo/issues/5" };
  assert.match(plan(missing, [journal]).title, /Добавить описание/);
});

test("маркер в чужой задаче и PR не подавляют новую находку", () => {
  const match = { ...plan(missing, []), html_url: "https://github.com/owner/repo/issues/12" };
  const outsider = { ...match, user: { login: "visitor" } };
  const pr = { ...match, user: { login: "github-actions[bot]" }, pull_request: {} };
  assert.ok(plan(missing, [outsider, pr]).title);
});

test("при недоступности сайта не диагностируется отсутствие описания", async () => {
  const report = await inspect(async () => new Response("503", { status: 503 }));
  assert.equal(report.status, 503);
  assert.equal(report.descriptionLength, null);
  const offline = await inspect(async () => { throw new Error("offline"); });
  assert.equal(offline.descriptionLength, null);
});
