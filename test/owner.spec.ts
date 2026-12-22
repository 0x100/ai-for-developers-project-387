import { expect, test } from "@playwright/test";

test("владелец исправляет занятый ID и публикует тип встречи", async ({ page }) => {
  const id = crypto.randomUUID();
  const title = `Разбор <проекта> ${id.slice(0, 8)}`;
  const description = "Обсудим тесты и сравним варианты решения.";
  await page.goto("/#owner");
  await page.getByLabel("Название").fill(title);
  await page.getByLabel("Описание").fill(description);
  await page.getByLabel("Длительность").fill("45");
  const identifier = page.getByLabel("ID", { exact: true });
  await identifier.fill("intro");
  const submit = page.getByRole("button", { name: "Создать тип встречи" });
  await submit.click();
  await expect(page.getByRole("alert")).toContainText("ID уже занят");

  await identifier.fill(id);
  await submit.click();
  const published = page.getByRole("button", { name: new RegExp(title) });
  await expect(published).toContainText(description);
  await expect(published).toContainText("45 мин");
  await published.click();
  await expect(page.getByText("Выберите свободное время.")).toBeVisible();
  await expect(page.getByText(/\d{2}:\d{2}–\d{2}:\d{2} МСК/)).toHaveCount(0);
  const slots = page.getByRole("group", { name: "Время" }).getByRole("button");
  await expect(slots.first()).toHaveText("09:00");
  await expect(slots.last()).toHaveText("17:15");
  await expect(slots.filter({ hasText: "–" })).toHaveCount(0);
  const submitBooking = page.getByRole("button", { name: "Подтвердить запись" });
  await expect(submitBooking).toBeDisabled();

  await page.getByRole("button", { name: "13:15", exact: true }).click();
  await expect(page.getByText(/(?:пн|вт|ср|чт|пт|сб|вс),\s+\d{1,2}\s+[а-яё]+\s+·\s+13:15–14:00\s+МСК/iu)).toBeVisible();
  await expect(page.getByRole("button", { name: "13:15", pressed: true })).toBeVisible();
  await expect(submitBooking).toBeEnabled();

  await page.getByRole("button", { name: "13:30", exact: true }).click();
  await expect(page.getByText(/· 13:30–14:15 МСК/)).toBeVisible();
  await expect(page.getByText("13:15–14:00 МСК")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "13:30", pressed: true })).toBeVisible();

  await page.getByRole("button", { name: "17:15", exact: true }).click();
  await expect(page.getByText(/· 17:15–18:00 МСК/)).toBeVisible();

  const dates = page.getByRole("group", { name: "Дата" }).getByRole("button");
  await dates.nth(1).click();
  await expect(page.getByText("Выберите свободное время.")).toBeVisible();
  await expect(page.getByText("17:15–18:00 МСК")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Подтвердить запись" })).toBeDisabled();
  await expect(page.getByRole("group", { name: "Время" }).getByRole("button", { pressed: true })).toHaveCount(0);
  await page.getByRole("button", { name: "09:00", exact: true }).click();
  await expect(page.getByText(/· 09:00–09:45 МСК/)).toBeVisible();

  await dates.nth(0).click();
  await page.getByRole("button", { name: "13:15", exact: true }).click();
  await expect(page.getByText(/· 13:15–14:00 МСК/)).toBeVisible();
  const guestName = "🐇".repeat(60);
  await page.getByLabel("Псевдоним").fill(guestName);
  await page.getByRole("button", { name: "Подтвердить запись" }).click();
  await expect(page.getByRole("heading", { name: "Вы записаны" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /13:15–14:00 МСК/ })).toBeVisible();
  await page.getByRole("link", { name: "Владельцу" }).click();
  const meeting = page.getByRole("listitem").filter({ hasText: guestName });
  await expect(meeting).toContainText(title);
  await expect(meeting).toContainText("13:15–14:00");
});
