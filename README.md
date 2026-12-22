# Созвон · Календарь звонков (продолжение)

[![hexlet-check](https://github.com/0x100/ai-for-developers-project-387/actions/workflows/hexlet-check.yml/badge.svg)](https://github.com/0x100/ai-for-developers-project-387/actions/workflows/hexlet-check.yml)
[![Check](https://github.com/0x100/ai-for-developers-project-387/actions/workflows/check.yml/badge.svg)](https://github.com/0x100/ai-for-developers-project-387/actions/workflows/check.yml)

[Открыть демо первой версии](https://calendar.45.132.185.57.nip.io/) · [Календарь владельца](https://calendar.45.132.185.57.nip.io/#owner)

[Учебный проект Хекслета](https://ru.hexlet.io/programs/ai-for-developers).
Один владелец, общий календарь, запись без регистрации.

## Сценарий

1. Откройте «Владельцу» и создайте тип встречи с идентификатором `review`, названием «Разбор проекта», описанием и длительностью 60 минут.
2. В каталоге выберите «Разбор проекта», завтрашнюю дату и свободное время, например 14:00. Укажите псевдоним и подтвердите запись.
3. Проверьте подтверждение и откройте «Владельцу». В списке появится встреча с 14:00 до 15:00. Для другого типа встречи начало в 14:30 уже недоступно, в 15:00 можно записаться.

Расписание открыто на 14 дней с завтрашнего дня, ежедневно с 09:00 до 18:00 МСК (UTC+3). Время начала кратно 15 минутам.
Все страницы публичны. Используйте вымышленные имена. После перезапуска процесса созданные типы встреч и бронирования сбрасываются.

## Локальный запуск

Нужен Node.js 26.13.0. Сервер использует встроенный HTTP-модуль, клиент собирается Vite.

```sh
npm ci
npm run build
npm start
```

Откройте [localhost:8080](http://localhost:8080). Для смены порта задайте `PORT`.

## Проверки

```sh
npx playwright install chromium --only-shell
npm run check
```

Общая команда собирает клиент, запускает Oxlint, проверку типов, тесты HTTP и Playwright с настоящим сервером.

## Контракт и задачи

[Трекер продолжения](https://github.com/0x100/ai-for-developers-project-387/issues) · [Схема работы агентов](https://files.hexlet.app/a/2ipc5m).
Основа — [проект 386](https://github.com/0x100/ai-for-developers-project-386/tree/c0d02abd63c706d18585c630078c4c21e828ab81).

[Карта решений](https://github.com/0x100/ai-for-developers-project-386/issues/2) и [спецификация с тикетами](https://github.com/0x100/ai-for-developers-project-386/issues/6) описывают границы проекта. В [словаре](GLOSSARY.md) собраны термины, в [ADR](docs/adr/) — причины принятых решений.

Измените [TypeSpec](contract/main.tsp) и выполните `npm run generate`. Команда заново создаст `generated/openapi.json` и клиент `generated/sdk/`. Сборка запускает генерацию автоматически. В браузере используйте функции SDK. Ответы сервера проверяются по HTTP.

## Docker

```sh
docker build -t call-calendar .
docker run --rm -p 127.0.0.1:8080:8080 -e PORT=8080 call-calendar
```

Контейнер запускает приложение без внешней базы. Используйте один экземпляр, иначе разные процессы не увидят занятое время друг друга.

## Публикация демо

Демо работает за Caddy. На сервере без Docker служба `hexlet-calendar` запускает Node.js из файловой системы того же образа через `RootDirectory` в systemd. Приложение слушает только локальный адрес. Обновляйте демо отдельно после сборки образа. Отправка в GitHub запускает проверки и подготовку релиза.

## MCP для альтернативного размещения

Для развёртывания на Render скопируйте [шаблон Codex](.codex/config.toml.example) в `.codex/config.toml`, если локального файла ещё нет. Иначе перенесите в него секцию `mcp_servers.render`. Перед запуском Codex задайте `RENDER_API_KEY` через менеджер секретов. Не добавляйте ключ в файл или Git. После подключения [Render MCP](https://render.com/docs/mcp-server) проверьте доступные рабочие пространства. Для демо выберите Docker, ветку `main`, проверку доступности по `/` и тариф Free. Если инструмент не предлагает Free, остановитесь до создания сервиса.
