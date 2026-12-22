import assert from "node:assert/strict";
import { test } from "node:test";
import { command, verifyBranch, parsePlan } from "./commands.mjs";

const event = {
  repository: { full_name: "owner/calendar", owner: { login: "owner" } },
  issue: { number: 1 },
  comment: { user: { login: "owner", type: "User" }, body: "/oc explain this issue" },
};

test("только команда владельца в начале комментария", () => {
  assert.equal(command(event).mode, "explain");
  for (const body of ["/octopus", "пример /oc объясни", "/oc"]) {
    assert.equal(command({ ...event, comment: { ...event.comment, body } }), null);
  }
  for (const user of [{ login: "guest", type: "User" }, { login: "owner", type: "Bot" }]) {
    assert.equal(command({ ...event, comment: { ...event.comment, user } }), null);
  }
});

test("обычная команда в issue не меняет код, а строка PR передаёт контекст", () => {
  const comment = { ...event.comment, body: "/opencode исправь", path: "web/main.ts", line: 12, diff_hunk: "@@ diff" };
  assert.equal(command({ ...event, comment }).mode, "explain");
  const inline = command({ ...event, issue: undefined, pull_request: { number: 7 }, comment });
  assert.equal(inline.mode, "fix");
  assert.match(inline.prompt, /web\/main.ts:12.*@@ diff/s);
});

test("правка только в ветке агента в том же репозитории", () => {
  const pr = { head: { repo: { full_name: "owner/calendar" }, ref: "agent/issue-1" }, state: "open", user: { login: "owner" } };
  assert.doesNotThrow(() => verifyBranch(pr, event.repository));
  assert.throws(() => verifyBranch({ ...pr, head: { ...pr.head, ref: "main" } }, event.repository));
  assert.throws(() => verifyBranch({ ...pr, head: { ...pr.head, repo: { full_name: "fork/calendar" } } }, event.repository));
});

test("новые тикеты могут зависеть только от опубликованных ранее", () => {
  const first = { title: "Интервал", body: "Критерии", blockedBy: [] };
  const second = { title: "Сброс", body: "Критерии", blockedBy: [1] };
  assert.deepEqual(parsePlan(JSON.stringify([first, second])), [first, second]);
  assert.throws(() => parsePlan(JSON.stringify([second, first])));
  assert.throws(() => parsePlan("[]"));
});
