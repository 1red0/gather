/** Picking the wedding's venues on their own page, and a ceremony held at the restaurant. */
import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, openDialog, openMenu, ro } from "./helpers";

// In the demo, whose wedding is this page's alone. Its first restaurant is picked, with a church and a City Hall.
test("a venue is picked from the list, and the ones picked say so", async ({ page }) => {
  await page.goto("/demo/venues");
  const row = (name: RegExp) => page.locator(".records-table tbody tr").filter({ hasText: name });
  const picked = (name: RegExp) => row(name).getByText(ro("Picked"), { exact: true });
  const pick = (name: RegExp) => row(name).getByRole("button", { name: ro("Pick for the wedding") });
  const [first, second] = [/Grădina cu Tei/, /Conacul de pe Lac/];
  await expect(picked(first)).toBeVisible();
  await expect(pick(first)).toHaveCount(0);
  await expect(picked(second)).toHaveCount(0);
  await expectNoHorizontalScroll(page);

  await pick(second).click();
  await expect(picked(second)).toBeVisible();
  await expect(picked(first)).toHaveCount(0);
  await page.getByRole("button", { name: ro("Undo"), exact: true }).click();
  await expect(picked(first)).toBeVisible();
});

test("the first church added is offered for the wedding", async ({ page }) => {
  await page.goto("/demo/venues");
  const rows = page.locator(".records-table tbody tr");
  const church = rows.filter({ has: page.locator(".type-church") });
  await church.getByRole("button", { name: ro("Delete") }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: ro("Delete") })
    .click();
  await expect(church).toHaveCount(0);

  const dialog = page.getByRole("dialog", { name: ro("Add venue") });
  await openDialog(page.locator("#add-button"), dialog);
  await dialog.locator('input[name="name"]').fill("Capela Exemplu");
  await dialog.locator('select[name="venue_type"]').selectOption("church");
  await dialog.getByRole("button", { name: ro("Save details") }).click();
  const offer = page.getByRole("status").filter({ hasText: ro("Venue added. Is it the one for your wedding?") });
  await offer.getByRole("button", { name: ro("Pick for the wedding") }).click();
  await expect(church.getByText(ro("Picked"), { exact: true })).toBeVisible();
});

test("a ceremony can be held at the restaurant", async ({ page }) => {
  await page.goto("/demo/event");
  const civil = page.locator(".event-slot.is-city_hall");
  await civil.getByRole("combobox").selectOption({ label: "Grădina cu Tei · 120 de invitați" });
  await page.getByRole("button", { name: ro("Save changes"), exact: true }).click();
  await expect(page.getByText(ro("You have unsaved changes."))).toHaveCount(0);
  // Without loading the page again, which would start the demo over.
  const menu = await openMenu(page);
  await menu.getByRole("link", { name: ro("Venues"), exact: true }).click();
  const cityHall = page.locator(".records-table tbody tr").filter({ has: page.locator(".type-city_hall") });
  await expect(cityHall).toContainText(ro("Not picked"));
  await expect(cityHall.getByRole("button", { name: ro("Pick for the wedding") })).toBeVisible();
});
