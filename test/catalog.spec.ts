import { expect, test } from "@playwright/test";

test("гость сравнивает типы встреч и выбирает консультацию", async ({ page }) => {
  await page.goto("/");
  const catalog = page.waitForResponse("/api/event-types");
  await page.getByRole("link", { name: "Выбрать встречу" }).click();
  const consultation = page.getByRole("button", { name: /Консультация/ });
  await expect(consultation).toBeVisible();
  expect((await catalog).status()).toBe(200);
  await expect(consultation).toContainText("Разберём конкретную задачу");
  await expect(consultation).toContainText("30 мин");
  await expect(page.getByRole("button", { name: /Знакомство/ })).toContainText("15 мин");
  await expect(page.getByRole("button", { name: /Рабочая сессия/ })).toContainText("60 мин");
  await consultation.click();
  await expect(page.getByRole("heading", { name: "Консультация" })).toBeVisible();
});
