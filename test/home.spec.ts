import { expect, test } from "@playwright/test";

test("с главной можно перейти к записи и встречам владельца", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Выбрать встречу" }).click();
  await expect(page.getByRole("heading", { name: "Типы встреч" })).toBeVisible();
  await page.getByRole("link", { name: "Владельцу" }).click();
  await expect(page.getByRole("heading", { name: "Предстоящие встречи" })).toBeVisible();
});

test("неизвестный адрес открывает главную", async ({ page }) => {
  await page.goto("/#unknown");
  await expect(page.getByRole("link", { name: "Выбрать встречу" })).toBeVisible();
});
