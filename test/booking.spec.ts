import { expect, test } from "@playwright/test";

test("гость бронирует время, владелец видит запись", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Выбрать встречу" }).click();
  await page.getByRole("button", { name: /Рабочая сессия/ }).click();
  const dates = page.getByRole("group", { name: "Дата" }).getByRole("button");
  const selection = page.locator("#selection");
  await expect(dates).toHaveCount(14);
  await dates.nth(1).click();
  await expect(selection).toHaveText("Выберите свободное время.");
  await expect(selection).not.toContainText(/\d{2}:\d{2}–\d{2}:\d{2} МСК/);
  const slot = page.getByRole("button", { name: "10:00", exact: true });
  await expect(slot).toHaveText("10:00");
  await slot.click();
  await expect(selection).toContainText(/· 10:00–11:00 МСК/);
  await expect(page.getByRole("button", { name: "Подтвердить запись" })).toBeEnabled();
  await page.getByLabel("Псевдоним").fill("Лис");
  await page.getByRole("button", { name: "Подтвердить запись" }).click();
  await expect(page.getByRole("heading", { name: "Вы записаны" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /10:00–11:00/ })).toBeVisible();
  await page.getByRole("link", { name: "Владельцу" }).click();
  const meeting = page.getByRole("listitem").filter({ hasText: "Лис" });
  await expect(meeting).toContainText("Рабочая сессия");
  await expect(meeting).toContainText("10:00–11:00");
});

test("две вкладки выбирают пересекающиеся слоты", async ({ page, context }) => {
  const other = await context.newPage();
  const selection = page.locator("#selection");
  const otherSelection = other.locator("#selection");
  await page.goto("/#types");
  await page.getByRole("button", { name: /Рабочая сессия/ }).click();
  await page.getByRole("button", { name: "10:00", exact: true }).click();
  await expect(selection).toContainText(/· 10:00–11:00 МСК/);
  await other.goto("/#types");
  await other.getByRole("button", { name: /Консультация/ }).click();
  await other.getByRole("button", { name: "10:30", exact: true }).click();
  await expect(otherSelection).toContainText(/· 10:30–11:00 МСК/);
  await page.getByLabel("Псевдоним").fill("Сова");
  await page.getByRole("button", { name: "Подтвердить запись" }).click();
  await expect(page.getByRole("heading", { name: "Вы записаны" })).toBeVisible();

  await other.getByLabel("Псевдоним").fill("Кит");
  await other.getByRole("button", { name: "Подтвердить запись" }).click();
  await expect(other.getByRole("alert")).toContainText(/занят/);
  await expect(otherSelection).not.toContainText("10:30–11:00 МСК");
  await expect(otherSelection).toHaveText("Выберите свободное время.");
  await expect(other.getByRole("button", { name: "Подтвердить запись" })).toBeDisabled();
  await expect(other.getByRole("group", { name: "Время" }).getByRole("button", { pressed: true })).toHaveCount(0);
  await expect(other.getByRole("button", { name: "10:30", exact: true })).toHaveCount(0);
  await expect(other.getByRole("button", { name: "11:00", exact: true })).toBeEnabled();
  await other.getByRole("button", { name: "11:00", exact: true }).click();
  await expect(otherSelection).toContainText(/· 11:00–11:30 МСК/);
});

test("после конфликта и сбоя сети нельзя выбрать устаревшие слоты", async ({ page, context }) => {
  const other = await context.newPage();
  const otherSelection = other.locator("#selection");
  for (const tab of [page, other]) {
    await tab.goto("/#book/workshop");
    await tab.getByRole("button", { name: "15:00", exact: true }).click();
    await expect(tab.locator("#selection")).toContainText(/· 15:00–16:00 МСК/);
    await tab.getByLabel("Псевдоним").fill("Лось");
  }
  await page.getByRole("button", { name: "Подтвердить запись" }).click();
  await expect(page.getByRole("heading", { name: "Вы записаны" })).toBeVisible();

  await other.route("**/api/slots?*", async route => {
    await expect(other.locator("#schedule")).toHaveJSProperty("inert", true);
    await context.setOffline(true);
    await route.continue();
  });
  await other.getByRole("button", { name: "Подтвердить запись" }).click();
  await expect(other.getByRole("status")).toContainText(/занято.*Обновите страницу/);
  await expect(other.getByRole("group", { name: "Дата" })).toBeHidden();
  await expect(otherSelection).not.toContainText("15:00–16:00 МСК");
  await expect(otherSelection).toHaveText("Выберите свободное время.");
  await expect(otherSelection).toBeHidden();
  await expect(other.locator('#times [aria-pressed="true"]')).toHaveCount(0);
});

test("ответ на прошлую запись не меняет заново открытое расписание", async ({ page }) => {
  await page.goto("/#book/intro");
  await page.getByRole("button", { name: "16:00", exact: true }).click();
  await page.getByLabel("Псевдоним").fill("Ёж");
  await page.route("**/api/bookings", async route => {
    await page.getByRole("link", { name: "Все типы встреч" }).click();
    await page.getByRole("button", { name: /Знакомство/ }).click();
    await page.getByRole("button", { name: "16:30", exact: true }).click();
    await route.continue();
  });
  const booking = page.waitForResponse("/api/bookings");
  await page.getByRole("button", { name: "Подтвердить запись" }).click();
  expect((await booking).status()).toBe(201);
  await expect(page.getByRole("button", { name: "16:30", pressed: true })).toBeVisible();
});

test("смена дня сбрасывает выбор, пустой день не показывает интервал", async ({ page }) => {
  const first = "2027-01-01";
  const second = "2027-01-02";
  const empty = "2027-01-03";
  await page.route("**/api/slots?*", route => route.fulfill({
    contentType: "application/json",
    body: JSON.stringify([
      { date: first, startsAt: [`${first}T13:15:00+03:00`] },
      { date: second, startsAt: [`${second}T09:00:00+03:00`] },
      { date: empty, startsAt: [] },
    ]),
  }));
  await page.goto("/#book/workshop");
  const selection = page.locator("#selection");
  await expect(selection).toHaveText("Выберите свободное время.");
  await page.getByRole("button", { name: "13:15", exact: true }).click();
  await expect(selection).toContainText(/· 13:15–14:15 МСК/);

  const dates = page.getByRole("group", { name: "Дата" }).getByRole("button");
  await dates.nth(1).click();
  await expect(selection).toHaveText("Выберите свободное время.");
  await expect(selection).not.toContainText("13:15–14:15 МСК");
  await expect(page.getByRole("button", { name: "Подтвердить запись" })).toBeDisabled();
  await expect(page.getByRole("group", { name: "Время" }).getByRole("button", { pressed: true })).toHaveCount(0);
  await page.getByRole("button", { name: "09:00", exact: true }).click();
  await expect(selection).toContainText(/· 09:00–10:00 МСК/);

  await dates.nth(2).click();
  await expect(selection).toHaveText("Выберите свободное время.");
  await expect(page.getByText("На этот день свободного времени нет.")).toBeVisible();
  await expect(selection).not.toContainText(/\d{2}:\d{2}–\d{2}:\d{2} МСК/);
  await expect(page.getByRole("button", { name: "Подтвердить запись" })).toBeDisabled();
});

test.describe("московское время независимо от часового пояса браузера", () => {
  test.use({ timezoneId: "America/New_York" });

  test("гость видит окончание слота консультации", async ({ page }) => {
    await page.goto("/#book/consultation");
    const dates = page.getByRole("group", { name: "Дата" }).getByRole("button");
    await dates.nth(4).click();
    await page.getByRole("button", { name: "09:00", exact: true }).click();
    await expect(page.locator("#selection")).toContainText(/(?:пн|вт|ср|чт|пт|сб|вс),\s+\d{1,2}\s+[а-яё]+\s+·\s+09:00–09:30\s+МСК/iu);
  });
});
