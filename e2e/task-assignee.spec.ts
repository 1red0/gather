import { expect, test } from "@playwright/test";

test("says who does a task, and shows only theirs", async ({ page }) => {
  await page.goto("/demo/tasks");
  const rows = page.locator("tbody tr");
  await expect(rows).toHaveCount(8);

  await page.getByRole("button", { name: "Adaugă sarcină" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Sarcină *").fill("Sună la florărie");
  await dialog.getByRole("button", { name: "Nașii" }).click();
  await expect(dialog.getByLabel("Cine se ocupă")).toHaveValue("Nașii");
  await dialog.getByRole("button", { name: "Salvează" }).click();
  await expect(dialog).toBeHidden();

  await page.getByLabel("Sarcinile cui").selectOption("Nașii");
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: "Sună la florărie" })).toContainText("Nașii");
  await page.getByLabel("Sarcinile cui").selectOption("Încă ale nimănui");
  await expect(rows).toHaveCount(1);
});
