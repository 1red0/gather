import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll } from "./helpers";

test("plans the wedding day hour by hour", async ({ page }) => {
  await page.goto("/demo/event");
  await page.getByRole("link", { name: "Planul zilei" }).click();
  const lines = page.locator(".day-plan > li");
  await expect(lines).toHaveCount(8);
  await expect(lines.last()).toContainText("00:30");

  await page.getByRole("button", { name: "Adaugă moment" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Ora *").fill("23:00");
  await dialog.getByLabel("Ce se întâmplă *").fill("Furatul miresei");
  await dialog.getByRole("button", { name: "Nașii" }).click();
  await dialog.getByRole("button", { name: "Salvează" }).click();
  await expect(lines.nth(7)).toContainText("Furatul miresei");
  await expect(lines.nth(7)).toContainText("Nașii");
  await expectNoHorizontalScroll(page);

  await page.getByRole("button", { name: "Șterge: Furatul miresei" }).click();
  await expect(lines).toHaveCount(8);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Descarcă PDF" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^ziua-nuntii-.*\d{4}\.pdf$/);
});

test("gives a task an hour once it has a day", async ({ page }) => {
  await page.goto("/demo/tasks");
  await page.getByRole("button", { name: "Adaugă sarcină" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Sarcină *").fill("Proba rochiei");
  await expect(dialog.getByLabel("Ora")).toBeHidden();
  await dialog.getByLabel("Termen").fill("2099-05-01");
  await dialog.getByLabel("Ora").fill("17:30");
  await dialog.getByRole("button", { name: "Salvează" }).click();
  await expect(page.locator("tbody tr").filter({ hasText: "Proba rochiei" })).toContainText("17:30");
});
