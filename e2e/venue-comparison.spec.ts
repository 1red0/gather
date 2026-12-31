import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, ro } from "./helpers";

// In the demo, whose wedding is this page's alone. It has two restaurants, with the first one picked.
test("the restaurants are compared, and picking another one changes the total until it is undone", async ({ page }) => {
  await page.goto("/demo/expenses");
  const total = page.locator(".expense-total-copy > strong:not(.estimated-value)");
  const inTotal = page.locator(".venue-included");
  const panel = page.locator(".venue-comparison");
  const show = panel.getByRole("button", { name: ro("Show: {title}", { title: ro("Compare venues") }) });
  await expect(panel).toBeVisible();
  if (await show.isVisible()) await show.click();
  await expect(panel.getByRole("row", { name: /Grădina cu Tei/ })).toContainText(ro("In the total"));
  const before = await total.innerText();
  const other = panel.getByRole("row", { name: /Conacul de pe Lac/ });
  const withOther = await other.locator(".venue-option-total strong").innerText();
  expect(withOther).not.toBe(before);
  await expectNoHorizontalScroll(page);

  await other.getByRole("button").click();
  await expect(other).toContainText(ro("In the total"));
  await expect(inTotal).toContainText("Conacul de pe Lac");
  await expect(inTotal).not.toContainText("Grădina cu Tei");

  await page.getByRole("button", { name: ro("Undo"), exact: true }).click();
  await expect(inTotal).toContainText("Grădina cu Tei");
  await expect(total).toHaveText(before);
});
