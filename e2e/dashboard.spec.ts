/** The dashboard's counts and its children report. */
import { expect, test } from "@playwright/test";
import { addGuest, expectDownload, expectNoHorizontalScroll, ro, uniqueName } from "./helpers";

test("dashboard: counts everyone and exports the children report", async ({ page, request }, testInfo) => {
  // The report downloads only when someone brings children.
  await addGuest(request, uniqueName(testInfo, "Irina"), { children_count: 1, children_menus: ["child"] });
  await page.goto("/dashboard");
  // At least the 7 mock guests (other tests add more while this runs).
  const guests = page
    .getByRole("article")
    .filter({ hasText: ro("Guests") })
    .first()
    .locator("strong");
  await expect.poll(async () => Number(await guests.textContent())).toBeGreaterThanOrEqual(7);
  await expect(page.getByRole("rowheader", { name: ro("Restaurant") })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await expectDownload(page, () => page.getByRole("button", { name: ro("Export PDF") }).click(), "pdf");
  await expectDownload(page, () => page.getByRole("button", { name: ro("Download CSV") }).click(), "csv");
});
