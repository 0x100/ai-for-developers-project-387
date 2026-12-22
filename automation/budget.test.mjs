import assert from "node:assert/strict";
import { test } from "node:test";
import { budget } from "./budget.mjs";

const comment = { issue: { number: 7, pull_request: {} } };
const line = { pull_request: { number: 7 } };
const env = { GITHUB_REPOSITORY: "owner/repo", GITHUB_RUN_ID: "40", GITHUB_RUN_ATTEMPT: "1" };
const current = { id: 40, display_title: "oc-pr-7", run_attempt: 1 };

function history(...runs) {
  return async () => Response.json({ workflow_runs: runs, total_count: runs.length });
}

test("общий и построчный комментарии расходуют две попытки одного PR", async () => {
  const discussion = { ...current, id: 38, event: "issue_comment" };
  const inline = { ...current, id: 39, event: "pull_request_review_comment" };
  const exhausted = await budget(comment, env, history(current, inline, discussion));
  assert.deepEqual(exhausted, { attempts: 3, allowed: false, reason: "limit_exhausted" });
  const second = await budget(line, env, history(current, discussion));
  assert.deepEqual(second, { attempts: 2, allowed: true, reason: "" });
});

test("другие PR, отфильтрованные комментарии и обычные issue не расходуют лимит", async () => {
  const runs = history(current, { ...current, id: 8, display_title: "oc-pr-71" },
    { ...current, id: 9, display_title: "opencode" });
  assert.equal((await budget(comment, env, runs)).attempts, 1);
  assert.equal((await budget({ issue: { number: 7 } }, env, runs)).attempts, 0);
});

test("отмена, тайм-аут и повторная попытка считаются даже при задержке обновления API", async () => {
  const prior = { ...current, id: 39, conclusion: "cancelled" };
  const retry = { ...env, GITHUB_RUN_ATTEMPT: "2" };
  assert.equal((await budget(line, retry, history(current, prior))).allowed, false);
  const timedOut = { ...prior, run_attempt: 2, conclusion: "timed_out" };
  assert.equal((await budget(comment, env, history(current, timedOut))).allowed, false);
  assert.equal((await budget(line, retry, history({ ...current, run_attempt: 2 }))).allowed, true);
});

test("учитывает старые запуски на второй странице и пропускает повторы между страницами", async () => {
  const unrelated = Array.from({ length: 99 }, (_, id) => ({ id: id + 50, display_title: "opencode" }));
  const pages = async url => {
    const page = new URL(url).searchParams.get("page");
    const runs = page === "2" ? [current, { ...current, id: 33, run_attempt: 2 }] : [current, ...unrelated];
    return Response.json({ workflow_runs: runs, total_count: 101 });
  };
  assert.equal((await budget(comment, env, pages)).attempts, 3);
});

test("нет допуска при ошибке API или неполной истории", async () => {
  await assert.rejects(budget(comment, env, async () => new Response("", { status: 403 })), /403/);
  await assert.rejects(budget(comment, env, history({ ...current, display_title: "opencode" })), /истори/);
  await assert.rejects(budget(comment, env, history(current, { ...current, id: 33, run_attempt: null })), /истори/);
  const partial = async () => Response.json({ workflow_runs: [current], total_count: 21 });
  await assert.rejects(budget(comment, env, partial), /истори/);
});
