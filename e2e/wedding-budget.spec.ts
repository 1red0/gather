import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, openDialog, ro } from "./helpers";

// In the demo, whose wedding is this page's alone: the wedding the tests share has one budget for all of them.
test("a budget set too low says how far over the costs are, and can be undone", async ({ page }) => {
  await page.goto("/demo/expenses");
  const panel = page.locator(".budget-panel");
  const dialog = page.getByRole("dialog", { name: ro("Total budget") });
  await expect(panel).toContainText(ro("Left in the budget"));

  await openDialog(panel.getByRole("button", { name: ro("Change the budget") }), dialog);
  const amount = dialog.getByLabel(ro("Amount"));
  await amount.fill("0");
  await dialog.getByRole("button", { name: ro("Save") }).click();
  await expect(dialog.getByRole("alert")).toHaveText(ro("Fill in an amount more than 0."));
  await amount.fill("1000");
  await dialog.getByLabel(ro("Currency")).selectOption("EUR");
  await dialog.getByRole("button", { name: ro("Save") }).click();
  await expect(dialog).toBeHidden();
  await expect(panel).toContainText(ro("Over budget"));
  await expectNoHorizontalScroll(page);

  await page.getByRole("button", { name: ro("Undo"), exact: true }).click();
  await expect(panel).toContainText(ro("Left in the budget"));

  await openDialog(panel.getByRole("button", { name: ro("Change the budget") }), dialog);
  await amount.fill("");
  await dialog.getByRole("button", { name: ro("Save") }).click();
  await expect(panel.getByRole("button", { name: ro("Set the budget") })).toBeVisible();
});
