import assert from "node:assert/strict";
import { test } from "node:test";
import { command, verifyBranch, parsePlan, ticketRefs, verifyApproval, verifyBlockers } from "./commands.mjs";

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

const published = {
  user: { login: "github-actions[bot]" }, created_at: "2026-12-01T10:00:00Z",
  body: "<!-- tickets-ready:2:3,4 -->\nСпецификация #2. Тикеты: #3, #4.",
};
const approval = {
  user: event.comment.user, created_at: "2026-12-01T10:01:00Z",
  body: "Согласовано #2 #3 #4", html_url: "https://github.com/owner/calendar/issues/1#issuecomment-14",
};
const plan = {
  owner: "owner", prompt: "implement-spec #2 " + approval.html_url,
  comments: [published, approval], spec: { number: 2, updated_at: published.created_at },
  tickets: [4, 3].map(number => ({ number, updated_at: published.created_at })),
};

test("реализация требует публикации полного плана ботом до согласования владельца", () => {
  assert.equal(verifyApproval(plan), approval.html_url);
  assert.throws(() => verifyApproval({ ...plan, comments: [approval] }));
  assert.throws(() => verifyApproval({ ...plan, tickets: plan.tickets.slice(1) }));
  assert.throws(() => verifyApproval({ ...plan, comments: [{ ...published, user: approval.user }, approval] }));
  assert.throws(() => verifyApproval({ ...plan, comments: [published, { ...approval, created_at: published.created_at }] }));
  assert.throws(() => verifyApproval({ ...plan, comments: [published, { ...approval, body: "Согласовано #2 #3" }] }));
});

test("изменённую спецификацию или тикет нужно согласовать заново", () => {
  const updated_at = "2026-12-01T10:02:00Z";
  assert.throws(() => verifyApproval({ ...plan, spec: { ...plan.spec, updated_at } }), /заново/);
  const tickets = [{ ...plan.tickets[0], updated_at }, plan.tickets[1]];
  assert.throws(() => verifyApproval({ ...plan, tickets }), /заново/);
});

test("открытая зависимость вне плана останавливает реализацию", () => {
  const internal = { id: 101, number: 3, state: "open" };
  const external = { ...internal, id: 102 };
  assert.doesNotThrow(() => verifyBlockers([internal], [internal, { ...external, state: "closed" }]));
  assert.throws(() => verifyBlockers([internal], [external]), /зависимость/);
});

test("для правки берём из Closes только тикеты без обращения и спецификации", () => {
  const body = "Обращение #1, спецификация #2.\n\nCloses #1\nCloses #2\nCloses #3\nCloses #4\n\nПример #6";
  assert.equal(ticketRefs(body), "#3 #4");
  assert.equal(ticketRefs(null), "");
});
