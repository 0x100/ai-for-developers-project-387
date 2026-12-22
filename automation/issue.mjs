import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { ask } from "./ask.mjs";
import { command, parsePlan, ticketMarker, ticketRefs, verifyApproval, verifyBlockers, verifyBranch } from "./commands.mjs";

const env = process.env;
const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, "utf8"));
const number = event.issue?.number ?? event.pull_request.number;
const repo = env.GITHUB_REPOSITORY;
const run = `${env.GITHUB_SERVER_URL}/${repo}/actions/runs/${env.GITHUB_RUN_ID}`;
const output = (name, value) => appendFileSync(env.GITHUB_OUTPUT, `${name}=${value}\n`);
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

function api(path, body) {
  const args = ["api", `repos/${repo}/${path}`];
  if (body) args.push("--input", "-");
  return JSON.parse(execFileSync("gh", args, { input: JSON.stringify(body), encoding: "utf8" }));
}

function list(path) {
  const args = ["api", `repos/${repo}/${path}?per_page=100`, "--paginate", "--slurp"];
  return JSON.parse(execFileSync("gh", args, { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 })).flat();
}

function describe(issue) {
  return `#${issue.number} ${issue.title}\n${issue.body}`;
}

function comment(text) {
  api(`issues/${number}/comments`, { body: `${text}\n\n[OpenCode · прогон](${run})` });
}

function createIssue(parent, title, body) {
  const issue = api("issues", { title, body: `Связано с #${parent}. Обращение #${number}.\n\n${body}\n\n[Прогон](${run})`, labels: ["ready-for-agent"] });
  api(`issues/${parent}/sub_issues`, { sub_issue_id: issue.id });
  return issue;
}

function prepare() {
  const { mode, prompt } = command(event);
  const issue = api(`issues/${number}`);
  const comments = list(`issues/${number}/comments`);
  let context = [describe(issue), ...comments.map(c => `@${c.user.login}: ${c.body}`)].join("\n");
  output("mode", mode);
  if (mode === "fix") {
    const pr = api(`pulls/${number}`);
    verifyBranch(pr, event.repository);
    output("sha", pr.head.sha);
    output("tickets", ticketRefs(pr.body));
    git("fetch", "--no-tags", "origin", pr.head.sha);
    const paths = git("diff", "--name-only", `${pr.base.sha}...${pr.head.sha}`).split("\n");
    if (paths.some(path => !/^(web|server|test)\//.test(path))) throw new Error("Проверьте область PR");
    git("switch", "--detach", pr.head.sha);
    output("branch", pr.head.ref);
  }
  if (mode === "to-tickets" || mode === "implement-spec") {
    const spec = Number(prompt.match(/#(\d+)/)?.[1]);
    const specs = list(`issues/${number}/sub_issues`);
    const parent = specs.find(child => child.number === spec);
    if (!parent) throw new Error("Нужна связанная спецификация");
    context += "\n" + describe(parent);
    output("spec", spec);
    const tickets = list(`issues/${spec}/sub_issues`);
    if (mode === "to-tickets" && tickets.length) throw new Error("У спецификации уже есть тикеты");
    if (mode === "implement-spec") {
      const approval = verifyApproval({ owner: event.repository.owner.login, prompt, comments, spec: parent, tickets });
      verifyBlockers(tickets, list(`issues/${spec}/dependencies/blocked_by`));
      for (const ticket of tickets) {
        const blockers = list(`issues/${ticket.number}/dependencies/blocked_by`);
        verifyBlockers(tickets, blockers);
        context += "\n" + describe(ticket) + "\nЗависит от " + blockers.map(t => "#" + t.number).join(", ");
      }
      const ids = [number, spec, ...tickets.map(t => t.number)];
      output("tickets", tickets.map(t => "#" + t.number).join(" "));
      output("branch", `agent/issue-${number}`);
      writeFileSync(`${env.RUNNER_TEMP}/links.md`, `Обращение #${number}, спецификация #${spec}. [Согласовано](${approval})\n\n` +
        ids.map(id => "Closes #" + id).join("\n"));
    }
  }
  if (mode === "to-spec" && api(`issues/${number}/sub_issues`).length) throw new Error("Проверьте существующую спецификацию");
  writeFileSync(`${env.RUNNER_TEMP}/context.json`, JSON.stringify({ mode, prompt, context }));
}

function respond() {
  const { mode, prompt, context } = JSON.parse(readFileSync(`${env.RUNNER_TEMP}/context.json`));
  const instructions = {
    explain: "Дай краткий ответ в Markdown. Ничего не меняй.",
    "to-spec": "Примени скилл to-spec. Верни только текст спецификации Markdown, включая основной, негативный и соседний сценарии.",
    "to-tickets": 'Примени to-tickets. Верни только JSON-массив объектов {"title":"…","body":"Markdown с критериями","blockedBy":[]}. Все три поля обязательны. Для первой задачи blockedBy — пустой массив [], для зависимых — номера предшественников с 1, например [1].',
    "implement-spec": "Примени implement-spec, tdd и code-review. Линейные тикеты реализуй в одном рабочем каталоге по зависимостям. Начни с тестов. Проверь итоговый diff логически. Верни описание для PR с разделами Изменение, Риск и Откат. Проверки выполнит CI.",
    fix: "Внеси только запрошенную правку в файлы текущего PR и коротко объясни её.",
  };
  const answer = ask(`Прочитай docs/agents/ и нужные скиллы.\nКонтекст GitHub:\n${context}\nКоманда владельца: ${prompt}\n${instructions[mode]}`);
  if (mode === "to-spec") {
    const spec = createIssue(number, "Спецификация · " + event.issue.title, answer);
    comment(`Спецификация #${spec.number} готова к проверке.`);
  } else if (mode === "to-tickets") {
    const created = [];
    for (const draft of parsePlan(answer)) {
      const ticket = createIssue(Number(env.SPEC), draft.title, draft.body);
      for (const id of draft.blockedBy) api(`issues/${ticket.number}/dependencies/blocked_by`, { issue_id: created[id - 1].id });
      created.push(ticket);
    }
    comment(`${ticketMarker(env.SPEC, created)}\nСпецификация #${env.SPEC}. Тикеты: ${created.map(t => "#" + t.number).join(", ")}. Проверьте объём перед реализацией.`);
  } else if (mode === "explain") {
    comment(answer);
  } else {
    writeFileSync(`${env.RUNNER_TEMP}/answer.md`, answer + "\n");
  }
}

if (process.argv[2] === "prepare") prepare();
else respond();
