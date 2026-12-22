import { appendFileSync, readFileSync } from "node:fs";

const limit = 2;
const pageSize = 100;

export async function budget(event, env, request = fetch) {
  if (!event.pull_request && !event.issue?.pull_request) return { attempts: 0, allowed: true, reason: "" };
  const number = event.pull_request?.number ?? event.issue.number;
  const url = `https://api.github.com/repos/${env.GITHUB_REPOSITORY}/actions/workflows/opencode.yml/runs`;
  const counts = new Map();
  for (let page = 1; ; page++) {
    const response = await request(`${url}?per_page=${pageSize}&page=${page}`, {
      headers: { Authorization: `Bearer ${env.GH_TOKEN}` },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`GitHub Actions HTTP ${response.status}`);
    const { workflow_runs: runs, total_count: total } = await response.json();
    const remaining = total - (page - 1) * pageSize;
    if (!Number.isSafeInteger(total) || runs.length < Math.min(pageSize, remaining)) {
      throw new Error("Неполная история запусков");
    }
    for (const run of runs) {
      if (run.display_title !== `oc-pr-${number}`) continue;
      if (!Number.isSafeInteger(run.run_attempt) || run.run_attempt < 1) {
        throw new Error("В истории нет номера попытки");
      }
      counts.set(run.id, run.run_attempt);
    }
    if (remaining <= pageSize) break;
  }
  const id = Number(env.GITHUB_RUN_ID);
  if (!counts.has(id)) throw new Error("В истории нет текущего запуска с ожидаемым именем");
  // При Re-run номер текущей попытки в REST может обновиться с задержкой.
  counts.set(id, Math.max(counts.get(id), Number(env.GITHUB_RUN_ATTEMPT)));
  const attempts = [...counts.values()].reduce((sum, count) => sum + count, 0);
  const allowed = attempts <= limit;
  return { attempts, allowed, reason: allowed ? "" : "limit_exhausted" };
}

if (import.meta.main) {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  const { attempts, allowed, reason } = await budget(event, process.env);
  console.log(`PR attempts: ${attempts}/${limit}. ${reason}`);
  appendFileSync(process.env.GITHUB_OUTPUT, `attempts=${attempts}\nallowed=${allowed}\nreason=${reason}\n`);
}
