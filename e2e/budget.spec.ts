/** The Budget page's totals, and a venue's real price. */
import { expect, type Page, test } from "@playwright/test";
import { addGuest, expectDownload, expectNoHorizontalScroll, openDialog, openMore, ro, uniqueName } from "./helpers";
import { MOCK_VENUES } from "./mock-data";
import { itemAt } from "../src/shared/item-at";

/** Opens a panel that phones keep folded. */
async function showDetails(page: Page, title: string) {
  const heading = page.getByRole("heading", { name: ro(title) });
  await expect(heading).toBeVisible();
  const show = page.getByRole("button", { name: ro("Show: {title}", { title: ro(title) }) });
  if (await show.isVisible()) await show.click();
}

test("budget: a payment opens at the vendor's payments, and on phones the details are folded", async ({
  page,
  isMobile,
}) => {
  await page.goto("/demo/expenses");
  await expect(page.getByText(ro("Next payment"))).toBeInViewport();
  const paid = page.getByRole("button", { name: /^Arată și \d+ (de )?cheltuieli plătite$/ });
  await expect(paid).toHaveCount(isMobile ? 1 : 0);

  const dialog = page.getByRole("dialog");
  await openDialog(page.getByRole("button", { name: /Formația, 5 ore/ }).first(), dialog);
  await expect(dialog.getByRole("group", { name: ro("Payments made") })).toBeInViewport();
  await dialog.getByRole("button", { name: ro("Cancel") }).click();
  await expect(dialog).toBeHidden();
  await expectNoHorizontalScroll(page);
});

test("budget: totals include the venues, and download as a PDF", async ({ page }) => {
  await page.goto("/expenses");
  await showDetails(page, "Cost details");
  // The church and City Hall fees are in the cost details.
  for (const fee of [itemAt(MOCK_VENUES.church.fees, 0).name, itemAt(MOCK_VENUES.cityHall.fees, 0).name]) {
    await expect(page.getByText(fee).first()).toBeVisible();
  }
  const total = page.getByText(/RON$/).first();
  await expect(total).not.toHaveText(/^0,00 RON$/);
  await expectNoHorizontalScroll(page);
  await openMore(page);
  await expectDownload(page, () => page.getByRole("button", { name: ro("Export PDF") }).click(), "pdf");

  // The dress costs 4000, 1000 of it paid: its own page says what is left.
  await page.goto("/attires");
  await expect(page.getByRole("row").filter({ hasText: "Rochie exemplu" })).toContainText(/Rămas de plată: 3\.000,00/);
});

test("budget: a guest without an answer is in the estimate, not in the budget so far", async ({
  page,
  request,
}, testInfo) => {
  await addGuest(request, uniqueName(testInfo, "Invitat"));
  for (const path of ["/expenses", "/dashboard"]) {
    await page.goto(path);
    await expect(page.getByText(ro("BUDGET SO FAR"))).toBeVisible();
    await expect(page.getByText(/^Pentru \d+ (de )?invitați care au confirmat$/)).toBeVisible();
    await expect(page.getByText(ro("ESTIMATED VALUE"))).toBeVisible();
    await expect(page.getByText(/^Pentru \d+ (de )?invitați: confirmați \d+, fără răspuns [1-9]\d*$/)).toBeVisible();
    await expectNoHorizontalScroll(page);
  }
});

test("venues: the final drinks price shows the real price per person next to the estimate", async ({
  page,
  request,
}, testInfo) => {
  const name = uniqueName(testInfo, "Restaurant");
  const created = await request.post("/api/v1/venues", { data: { name, price_drinks: 100 } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id } = (await created.json()) as { id: number };

  await page.goto("/venues");
  const row = page.getByRole("row", { name: new RegExp(name) });
  await expect(async () => {
    await row.getByRole("button", { name: ro("Edit") }).click();
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const dialog = page.getByRole("dialog");
  const final = dialog.getByLabel(new RegExp(ro("Final drinks price, in total")));
  // Only an estimated price has a final one.
  await expect(final).toHaveCount(0);
  await dialog.getByLabel(new RegExp(ro("Drinks pricing"))).selectOption("average_per_person");
  await final.fill("100000");
  const comparison = dialog.getByRole("group", { name: ro("Drinks per person") });
  await expect(comparison).toContainText(ro("Real per person"));
  await expect(comparison).toContainText(/mai mult de persoană/);
  await expectNoHorizontalScroll(page);
  await dialog.getByRole("button", { name: ro("Save changes") }).click();

  await expect(row).toContainText(ro("Drinks, real price per person"));
  await expect(row).toContainText(/100\.000,00/);
  await expectNoHorizontalScroll(page);
  await request.delete(`/api/v1/venues/${id}`);
});
