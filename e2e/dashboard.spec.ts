/** The dashboard's top, its counts and where they lead, and its children report. */
import { expect, test } from "@playwright/test";
import { addGuest, expectDownload, expectNoHorizontalScroll, openDialog, ro, searchFor, uniqueName } from "./helpers";
import { daysFromNow, MOCK_COUPLE, MOCK_VENUES } from "./mock-data";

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

test("dashboard: opens with the couple and the days left, and a number leads to its guests", async ({
  page,
  request,
}, testInfo) => {
  const waiting = uniqueName(testInfo, "Dana");
  await addGuest(request, waiting);
  const coming = uniqueName(testInfo, "Zoe");
  await addGuest(request, coming, { rsvp_status: "yes" });
  await page.goto("/dashboard");
  const top = page.getByRole("region", { name: `${MOCK_COUPLE.bride} & ${MOCK_COUPLE.groom}` });
  // The mock wedding is 200 days after today in UTC; near midnight Romania is a day ahead.
  await expect(top).toContainText(/Peste (199|200) de zile/);
  await expect(top).toContainText(MOCK_VENUES.restaurant.name);

  await page.getByRole("link", { name: new RegExp(`^${ro("Awaiting reply")}`) }).click();
  await expect(page).toHaveURL(/\/guests\?rsvp_status=pending$/);
  await searchFor(page, waiting);
  await expect(page.getByText(waiting)).toBeVisible();
  await searchFor(page, coming);
  await expect(page.getByText(ro("No matches found"))).toBeVisible();
});

test("dashboard: something coming up opens right there", async ({ page, request }, testInfo) => {
  const title = uniqueName(testInfo, "Sună la florărie");
  // Late, so it is under the one line that counts them.
  const response = await request.post("/api/v1/tasks", { data: { title, due_date: daysFromNow(-3) } });
  expect(response.ok()).toBeTruthy();
  await page.goto("/dashboard");
  const item = page.getByRole("button", { name: title });
  await expect(async () => {
    if (!(await item.isVisible())) await page.locator(".upcoming-late > button").click({ timeout: 1000 });
    await expect(item).toBeVisible({ timeout: 1000 });
  }).toPass();
  const form = page.getByRole("dialog");
  await openDialog(item, form);
  await expect(form.locator(`input[name="title"]`)).toHaveValue(title);
});
