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
  await page.getByRole("button", { name: "13:15", exact: true }).click();
  const guestName = "🐇".repeat(60);
  await page.getByLabel("Псевдоним").fill(guestName);
  await page.getByRole("button", { name: "Подтвердить запись" }).click();
  await expect(page.getByRole("heading", { name: "Вы записаны" })).toBeVisible();
  await expect(page.getByText("13:15–14:00", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "Владельцу" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: guestName })).toContainText(title);
});
