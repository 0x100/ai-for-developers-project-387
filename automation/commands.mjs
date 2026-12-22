export function command({ comment, issue, pull_request, repository }) {
  if (comment.user.type !== "User" || comment.user.login !== repository.owner.login) return null;
  const match = comment.body.trimEnd().match(/^\/(?:oc|opencode) (.+)$/is);
  if (!match) return null;
  let prompt = match[1];
  let mode = "explain";
  if (pull_request || issue.pull_request) {
    mode = "fix";
    if (comment.path) prompt += `\n${comment.path}:${comment.line ?? comment.original_line}\n${comment.diff_hunk}`;
  } else {
    mode = prompt.match(/^(to-spec|to-tickets|implement-spec)\b/)?.[1] ?? mode;
  }
  return { mode, prompt };
}

export function verifyBranch(pr, repository) {
  if (pr.state !== "open" || pr.user.login !== repository.owner.login ||
      pr.head.repo?.full_name !== repository.full_name || !/^agent\/issue-\d+$/.test(pr.head.ref)) {
    throw new Error("Правки доступны только для открытого PR владельца из ветки агента");
  }
}

export function parsePlan(text) {
  const tickets = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
  if (!Array.isArray(tickets) || !tickets.length || tickets.length > 5) throw new Error("Ожидалось от 1 до 5 задач");
  for (const [index, ticket] of tickets.entries()) {
    if (!ticket.title?.trim() || !ticket.body?.trim() || !Array.isArray(ticket.blockedBy) ||
        ticket.blockedBy.some(n => !Number.isInteger(n) || n < 1 || n > index)) {
      throw new Error("Проверьте описание и зависимости тикета " + (index + 1));
    }
  }
  return tickets;
}

export function ticketMarker(spec, tickets) {
  const numbers = tickets.map(t => t.number).sort((a, b) => a - b);
  return `<!-- tickets-ready:${spec}:${numbers.join(",")} -->`;
}

export function verifyApproval({ owner, prompt, comments, spec, tickets }) {
  const marker = ticketMarker(spec.number, tickets);
  const publication = comments.find(c => c.user.login === "github-actions[bot]" && c.body.startsWith(marker));
  if (!publication || !tickets.length) throw new Error("Не подтверждена публикация всех тикетов");
  const issues = [spec, ...tickets];
  const approval = comments.find(c => c.user.login === owner && prompt.split(/\s+/).includes(c.html_url));
  if (!approval || approval.created_at <= publication.created_at ||
      !approval.body.startsWith("Согласовано") ||
      !issues.every(issue => new RegExp(`#${issue.number}\\b`).test(approval.body))) {
    throw new Error("Требуется ссылка на согласование спецификации и всех тикетов после их публикации");
  }
  if (issues.some(issue => !issue.updated_at || issue.updated_at > approval.created_at)) {
    throw new Error("Спецификацию и тикеты нужно согласовать заново");
  }
  return approval.html_url;
}

export function verifyBlockers(tickets, blockers) {
  const external = blockers.find(b => b.state === "open" && !tickets.some(t => t.id === b.id));
  if (external) throw new Error(`Открыта внешняя зависимость: ${external.html_url}`);
}

export function ticketRefs(body) {
  const [, links = ""] = (body ?? "").split(/\r?\n\r?\n/, 2);
  // Первые две строки Closes в links.md закрывают обращение и спецификацию.
  return [...links.matchAll(/^Closes (#\d+)$/gm)].slice(2).map(match => match[1]).join(" ");
}
