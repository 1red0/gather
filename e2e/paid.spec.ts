/** "I paid" on a reminder and in the Budget table, and instalments in a vendor's form (#344). */
import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, openDialog, ro } from "./helpers";

test("payments: a reminder is written down as paid, with the amount and today filled in", async ({ page }) => {
  await page.goto("/demo/dashboard");
  const reminder = page.getByRole("listitem").filter({ hasText: "Formația, 5 ore" });
  const dialog = page.getByRole("dialog");
  // It is late, so it is under the one line that counts them.
  await expect(async () => {
    if (!(await reminder.isVisible())) await page.locator(".upcoming-late > button").click({ timeout: 1000 });
    await expect(reminder).toBeVisible({ timeout: 1000 });
  }).toPass();
  await openDialog(reminder.getByRole("button", { name: /^Am plătit/ }), dialog);
  // The row it was opened from doesn't push its parts off the screen.
  await expect(dialog.getByRole("button", { name: ro("Save payment") })).toBeInViewport();
  // The band's 1.800 €, 500 € of it already paid.
  const amount = dialog.getByLabel(ro("Amount"));
  await expect(amount).toHaveValue("1300");
  await expect(dialog.getByLabel(ro("Paid on"))).not.toHaveValue("");
  await expect(dialog.getByLabel(ro("When is the next payment?"))).toHaveCount(0);

  // Less than what was due: the date it was due is over, so it asks for the next one.
  await amount.fill("300");
  await expect(dialog.getByLabel(ro("When is the next payment?"))).toBeVisible();
  await expectNoHorizontalScroll(page);
  await dialog.getByRole("button", { name: ro("Save payment") }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status")).toContainText("300,00");
  // Without a next date there is nothing to remind of.
  await expect(reminder).toHaveCount(0);
});

test("payments: a reminder leads to its line on the Budget page", async ({ page }) => {
  await page.goto("/demo/dashboard");
  await page.getByRole("link", { name: /Grădina cu Tei/ }).click();
  const line = page.getByRole("row", { name: /Grădina cu Tei/ }).filter({ hasText: "A doua rată" });
  await expect(line).toBeInViewport();
  await expect(line).toHaveClass(/is-linked/);
});

test("payments: an instalment that is paid moves to the payments of the form", async ({ page }) => {
  await page.goto("/demo/venues");
  const dialog = page.getByRole("dialog");
  const venue = page.getByRole("row", { name: /Grădina cu Tei/ });
  await openDialog(venue.getByRole("button", { name: ro("Edit") }), dialog);
  await dialog.getByRole("button", { name: ro("Instalment {n}: I paid it", { n: 1 }) }).click();
  await expect(dialog.getByLabel(ro("Payment {n}: amount", { n: 2 }))).toHaveValue("2000");
  await expect(dialog.getByLabel(ro("Instalment {n}: date", { n: 1 }))).toHaveCount(0);
  await dialog.getByRole("button", { name: ro("Plan an instalment") }).click();
  await dialog.getByLabel(ro("Instalment {n}: date", { n: 1 })).fill("2030-05-01");
  await dialog.getByLabel(/^Rata 1: suma/).fill("500");
  await expectNoHorizontalScroll(page);
  await dialog.getByRole("button", { name: ro("Save changes") }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status")).toBeVisible();
});
