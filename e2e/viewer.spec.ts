import { expect, test, type Page } from "@playwright/test";

import { expectDownload, expectNoHorizontalScroll, openMore, ro, showPlan, unfold } from "./helpers";
import { MOCK_GUESTS } from "./mock-data";
import { E2E_VIEWER } from "./user";

/**
 * The godparents' view-only account: every page and export, no way to
 * change anything. Signs in on its own instead of using the couple's session.
 */
test.use({ storageState: { cookies: [], origins: [] } });

test.beforeEach(async ({ page }) => {
  await page.goto("/login");
  await page.locator('input[name="username"]').fill(E2E_VIEWER.username);
  await page.locator('input[name="password"]').fill(E2E_VIEWER.password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

/** Waits until the page knows the account is view-only (the edit controls are gone by then). */
async function viewOnly(page: Page) {
  await expect(page.locator(".user-role")).toHaveText(ro("View only"));
}

test("dashboard: says that nothing can be changed, and finds someone's table", async ({ page }) => {
  await viewOnly(page);
  await expect(page.getByRole("note")).toContainText(ro("You can look at the plan, but not change it."));
  const panel = page.getByRole("region", { name: ro("Find someone") });
  await panel.getByRole("searchbox").fill(MOCK_GUESTS[0].name);
  await expect(panel.getByRole("listitem").first()).toContainText(MOCK_GUESTS[0].name);
  await expectNoHorizontalScroll(page);
});

test("guests: the list and each guest's details show, but nothing can be changed", async ({ page }) => {
  const guest = MOCK_GUESTS[0].name;
  await page.goto("/guests");
  await viewOnly(page);
  await expect(page.getByText(guest).first()).toBeVisible();
  await expect(page.getByRole("button", { name: ro("Add guest") })).toHaveCount(0);
  await expect(page.getByRole("button", { name: ro("Edit") })).toHaveCount(0);
  await expect(page.getByRole("button", { name: ro("Delete") })).toHaveCount(0);
  await expect(page.locator(".rsvp-link-action")).toHaveCount(0);
  await expect(page.locator("select.rsvp-select")).toHaveCount(0);

  await (
    await unfold(page.locator("tr").filter({ hasText: guest }))
  )
    .getByRole("button", { name: ro("Details") })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: guest })).toBeVisible();
  // A card to read, not a form.
  await expect(dialog.getByRole("term").filter({ hasText: ro("Table") })).toBeVisible();
  await expect(dialog.locator("input, select, textarea")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: ro("Save changes") })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await dialog.getByRole("button", { name: ro("Close"), exact: true }).click();
  await expect(dialog).toHaveCount(0);

  await openMore(page);
  const csv = await expectDownload(page, () => page.getByRole("button", { name: ro("Download CSV") }).click(), "csv");
  expect(csv.toString("utf8")).toContain(guest);
});

test("seating: tables show and the plan downloads, but nobody can be moved", async ({ page }) => {
  await page.goto("/seating");
  await viewOnly(page);
  await expect(page.getByRole("button", { name: ro("Add table") })).toHaveCount(0);
  await expect(page.locator("button.party-chip")).toHaveCount(0);
  await expect(page.locator(".party-chip").first()).toBeVisible();
  await expectDownload(page, () => page.getByRole("button", { name: ro("Export PDF") }).click(), "pdf");
});

test("seating: the room plan shows, without tools to change it", async ({ page }) => {
  await page.goto("/seating");
  await viewOnly(page);
  await showPlan(page);
  const plan = page.getByRole("group", { name: ro("Room plan") });
  await expect(plan).toBeVisible();
  await expect(page.getByLabel(ro("Add to the room"))).toHaveCount(0);
  await expect(page.getByRole("button", { name: ro("Preset layouts") })).toHaveCount(0);
  await plan.getByRole("button", { name: /^Masa 1,/ }).click();
  await expect(page.getByRole("region", { name: "Masa 1", exact: true })).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: ro("Shape") })).toHaveCount(0);
});

test("event: the dates and places show, but can't be edited", async ({ page }) => {
  await page.goto("/event");
  await viewOnly(page);
  await expect(
    page
      .getByRole("region", { name: ro("When and where") })
      .getByText("2027")
      .first(),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: ro("Coming to the church") }).getByRole("listitem")).not.toHaveCount(0);
  await expect(page.locator("main").locator("input, select")).toHaveCount(0);
  await expect(page.getByRole("button", { name: ro("Save changes") })).toHaveCount(0);
  await expect(page.getByRole("button", { name: ro("Save list") })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
});

test("history: changes are listed without Undo", async ({ page }) => {
  await page.goto("/history");
  await viewOnly(page);
  await expect(page.locator(".history-undo")).toHaveCount(0);
});

test("expenses: nothing tells that there are receipts", async ({ page }) => {
  await page.goto("/attires");
  await viewOnly(page);
  await page
    .getByRole("row")
    .filter({ hasText: "Rochie exemplu" })
    .getByRole("button", { name: ro("Details") })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("term").filter({ hasText: ro("Payments") })).toBeVisible();
  await expect(dialog.getByRole("group", { name: ro("Files"), exact: true })).toHaveCount(0);
  expect((await page.request.get("/api/v1/attachments")).status()).toBe(403);
});

test("the server refuses a change even when sent directly", async ({ page }) => {
  const response = await page.request.post("/api/v1/tasks", { data: { title: "Should not be saved" } });
  expect(response.status()).toBe(403);
});
