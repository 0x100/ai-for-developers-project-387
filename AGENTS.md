# Календарь звонков

Node.js 26.13.0. Установка — `npm ci`, затем `npx playwright install chromium --only-shell`.
Сборка — `npm run build`, запуск — `npm start` (PORT по умолчанию 8080).
Перед коммитом запускайте `npm run check`, как в CI. Отдельно доступны `npm run lint`,
`npm test` и `npm run e2e`. Тесты требуют собранного приложения.

- `server/` — HTTP и календарь, `web/` — клиент, `test/` — HTTP и Playwright.
- Меняйте API сначала в `contract/main.tsp`. Запускайте `npm run generate`.
  Не редактируйте `generated/openapi.json`, `generated/sdk/` и `dist/` вручную.
  В браузере вызывайте API только через SDK.
- Используйте Conventional Commits. В коммитах реализации указывайте номер тикета, например `feat: показать каталог (#7)`.
- Сохраняйте имя репозитория и `.github/workflows/hexlet-check.yml`.

## Agent skills

Скиллы mattpocock/skills используют [GitHub Issues](docs/agents/issue-tracker.md),
[метки](docs/agents/triage-labels.md) и [словарь и решения](docs/agents/domain.md).
Перед `implement-spec` прочитайте спецификацию, дочерние тикеты и их зависимости.
