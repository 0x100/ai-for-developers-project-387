import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const url = "https://calendar.45.132.185.57.nip.io/";

export function plan(report, issues) {
  let key = "present";
  let title = "Журнал проверки описания главной страницы";
  if (report.descriptionLength === null) {
    key = "unavailable";
    title = "Нет данных для проверки главной страницы";
  } else if (report.descriptionLength === 0) {
    key = "missing";
    title = "Добавить описание главной страницы в meta description";
  }

  const marker = `<!-- audit:description:${key}:${url} -->`;
  const known = issues.find(issue => !issue.pull_request &&
    (issue.user?.login === "github-actions[bot]" || issue.author_association === "OWNER") &&
    (issue.body?.includes(marker) || issue.title === title));
  if (known) return { existing: known.html_url };
  const evidence = `HTTP ${report.status ?? "без ответа"}, длина meta description — ${report.descriptionLength ?? "нет данных"}.`;
  return { title, body: `${marker}\n\n[Главная страница](${url}) · ${evidence}\n\n` };
}

export async function inspect(request = fetch) {
  const report = { url, status: null, descriptionLength: null };
  let html;
  try {
    const response = await request(url, { signal: AbortSignal.timeout(15000), redirect: "error" });
    report.status = response.status;
    if (!response.ok) return report;
    html = await response.text();
  } catch (error) {
    console.error("Не удалось загрузить календарь", error.message);
    return report;
  }

  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ offline: true, javaScriptEnabled: false });
    await page.setContent(html);
    if (await page.locator("#home").count()) {
      const description = page.locator('head meta[name="description" i]');
      const content = await description.count() ? await description.first().getAttribute("content") : "";
      report.descriptionLength = content?.trim().length ?? 0;
    }
    return report;
  } finally {
    await browser.close();
  }
}

if (import.meta.main) {
  const { RUNNER_TEMP, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env;
  const reportPath = `${RUNNER_TEMP}/report.json`;
  if (process.argv[2] === "inspect") {
    const report = JSON.stringify(await inspect());
    writeFileSync(reportPath, report);
    console.log(report);
  } else if (process.argv[2] === "plan") {
    const report = JSON.parse(readFileSync(reportPath, "utf8"));
    const pages = JSON.parse(readFileSync(0, "utf8"));
    const issue = plan(report, pages.flat());
    if (issue.existing) {
      const message = `Результат уже опубликован в ${issue.existing}. Повторный вызов агента не нужен.`;
      console.log(message);
      appendFileSync(GITHUB_STEP_SUMMARY, message + "\n");
    } else {
      const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;
      const run = `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`;
      writeFileSync(`${RUNNER_TEMP}/issue.md`, `${issue.body}[Прогон и отчёт](${run})\n\n`);
      appendFileSync(GITHUB_OUTPUT, `title=${issue.title}\n`);
    }
  } else {
    throw new Error("Укажите inspect или plan");
  }
}
