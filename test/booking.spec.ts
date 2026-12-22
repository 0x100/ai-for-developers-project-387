import { expect, test } from "@playwright/test";

test("гость бронирует время, владелец видит запись", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Выбрать встречу" }).click();
  await page.getByRole("button", { name: /Рабочая сессия/ }).click();
  const dates = page.getByRole("group", { name: "Дата" }).getByRole("button");
  await expect(dates).toHaveCount(14);
  await dates.nth(1).click();
  await page.getByRole("button", { name: "10:00", exact: true }).click();
  await page.getByLabel("Псевдоним").fill("Лис");
  await page.getByRole("button", { name: "Подтвердить запись" }).click();
  await expect(page.getByRole("heading", { name: "Вы записаны" })).toBeVisible();
  await expect(page.getByText(/10:00–11:00/)).toBeVisible();
  await page.getByRole("link", { name: "Владельцу" }).click();
  const meeting = page.getByRole("listitem").filter({ hasText: "Лис" });
  await expect(meeting).toContainText("Рабочая сессия");
  await expect(meeting).toContainText("10:00–11:00");
});

test("две вкладки выбирают пересекающиеся слоты", async ({ page, context }) => {
  const other = await context.newPage();
  await page.goto("/#types");
  await page.getByRole("button", { name: /Рабочая сессия/ }).click();
  await page.getByRole("button", { name: "10:00", exact: true }).click();
  await other.goto("/#types");
  await other.getByRole("button", { name: /Консультация/ }).click();
  await other.getByRole("button", { name: "10:30", exact: true }).click();
  await page.getByLabel("Псевдоним").fill("Сова");
  await page.getByRole("button", { name: "Подтвердить запись" }).click();
  await expect(page.getByRole("heading", { name: "Вы записаны" })).toBeVisible();

  await other.getByLabel("Псевдоним").fill("Кит");
  await other.getByRole("button", { name: "Подтвердить запись" }).click();
  await expect(other.getByRole("alert")).toContainText(/занят/);
  await expect(other.getByRole("button", { name: "10:30", exact: true })).toHaveCount(0);
  await expect(other.getByRole("button", { name: "11:00", exact: true })).toBeEnabled();
});

test("после конфликта и сбоя сети нельзя выбрать устаревшие слоты", async ({ page, context }) => {
  const other = await context.newPage();
  for (const tab of [page, other]) {
    await tab.goto("/#book/intro");
    await tab.getByRole("button", { name: "15:00", exact: true }).click();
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
