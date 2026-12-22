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
