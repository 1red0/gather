import { expect, type Page, test } from "@playwright/test";

import { expectNoHorizontalScroll, ro } from "./helpers";

/** The panel with the venues side by side, which phones keep folded. */
async function openComparison(page: Page) {
  await page.goto("/demo/expenses");
  const panel = page.locator(".venue-comparison");
  const show = panel.getByRole("button", { name: ro("Show: {title}", { title: ro("Compare venues") }) });
  await expect(panel).toBeVisible();
  if (await show.isVisible()) await show.click();
  return panel;
}

// In the demo, whose wedding is this page's alone. It has two restaurants, with the first one picked.
test("the restaurants are compared, and picking another one changes the total until it is undone", async ({ page }) => {
  const panel = await openComparison(page);
  const total = page.locator(".expense-total-copy > strong:not(.estimated-value)");
  const inTotal = page.locator(".venue-included");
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

test("the restaurants are compared for a number of guests, with who has room for them", async ({ page }) => {
  const panel = await openComparison(page);
  const small = panel.getByRole("row", { name: /Grădina cu Tei/ });
  const large = panel.getByRole("row", { name: /Conacul de pe Lac/ });
  await expect(small).toContainText(ro("menu and drinks"));
  await expect(small).not.toContainText(ro("Not everyone fits"));
  const cost = await small.getByRole("cell").nth(3).innerText();

  // The first holds 120, the other 150.
  const guests = panel.getByLabel(ro("Compare for how many guests?"));
  await guests.fill("130");
  await expect(small).toContainText(ro("Not everyone fits"));
  await expect(large).not.toContainText(ro("Not everyone fits"));
  await expect(small.getByRole("cell").nth(3)).not.toHaveText(cost);
  await expect(panel).toContainText(/pentru 130 de invitați cu meniu standard/);
  await expectNoHorizontalScroll(page);

  await guests.fill("");
  await expect(small.getByRole("cell").nth(3)).toHaveText(cost);
});

test("a restaurant that is too small says so on its page, on the event and on the dashboard", async ({ page }) => {
  await page.goto("/demo/venues");
  await page
    .getByRole("row", { name: /Grădina cu Tei/ })
    .getByRole("button", { name: `${ro("Edit")}: Grădina cu Tei` })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.locator('input[name="capacity"]').fill("30");
  await dialog.getByRole("button", { name: ro("Save changes") }).click();
  const places = /Încap 30, vin \d+, invitați \d+/;
  await expect(page.getByRole("row", { name: /Grădina cu Tei/ })).toContainText(places);

  // The demo keeps its changes only while its pages are open, so these are reached by their links.
  const open = async (path: string) => page.locator(`a[href="/demo/${path}"]`).first().dispatchEvent("click");
  await open("dashboard");
  await expect(page.locator(".inline-notice", { hasText: places })).toBeVisible();
  await open("event");
  const party = page.locator(".event-slot.is-restaurant");
  await expect(party).toContainText(places);
  await expect(party.locator("option", { hasText: "Conacul de pe Lac · 150 de invitați" })).toBeAttached();
  await party.getByRole("combobox").selectOption({ label: "Conacul de pe Lac · 150 de invitați" });
  await expect(party).not.toContainText(places);
});
