import { expect, test, type Page } from "@playwright/test";

import { ro } from "./helpers";

/** The switch is in the menu, which slides in on a phone. */
async function pick(page: Page, currency: "RON" | "EUR") {
  const option = page.getByRole("radio", { name: currency, exact: true });
  await expect(async () => {
    if (!(await option.isVisible())) await page.getByRole("button", { name: ro("Open menu") }).click();
    await option.click({ timeout: 2_000 });
    await expect(option).toBeChecked({ timeout: 500 });
  }).toPass();
  if (await page.locator(".menu-open").count()) await page.keyboard.press("Escape");
}

test("the currency picked in the menu holds on every page and after a reload", async ({ page }) => {
  // A round rate, so the amounts don't depend on the day.
  await page.route("**/api/v1/exchange-rate", (route) =>
    route.fulfill({ json: { rate: 5, date: "2026-12-22", source: "BNR" } }),
  );

  const total = page.locator(".expense-total-copy > strong:not(.estimated-value)");
  await page.goto("/expenses");
  await expect(total).toContainText("RON");
  const value = async () => Number((await total.innerText()).replace(/[^\d,]/g, "").replace(",", "."));
  const inRon = await value();

  await pick(page, "EUR");
  await expect(total).toContainText("€");
  // Other tests add costs meanwhile, but this page was loaded once.
  expect(await value()).toBeCloseTo(inRon / 5, 1);
  await expect(page.locator(".exchange-rate-status")).toContainText("1 EUR = 5,0000 RON · BNR · 22 dec. 2026");

  await page.goto("/dashboard");
  await expect(page.locator(".cost-label strong").first()).toContainText("€");
  await page.reload();
  await expect(page.locator(".cost-label strong").first()).toContainText("€");

  await page.goto("/venues");
  await expect(page.getByText("€").first()).toBeVisible();
  await expect(page.getByText(/\d RON/)).toHaveCount(0);

  await page.goto("/dashboard");
  await pick(page, "RON");
  await expect(page.locator(".cost-label strong").first()).toContainText("RON");
});
