import { expect, test } from "@playwright/test";

import { ro } from "./helpers";
import { MOCK_COUPLE, MOCK_GODPARENTS } from "./mock-data";

test.describe.configure({ mode: "serial" });

/**
 * The couple and godparents always sit at the wedding party table. Deleting
 * it and adding a new one seats them there again at once. It is always the
 * first table, and the parents' table the second.
 *
 * These change the shared mock tables, so they run on their own after the
 * other tests (the "wedding-party" project in playwright.config.ts), one
 * after the other.
 */
test("seating: a new wedding party table seats the couple and godparents", async ({ page }) => {
  const party = [MOCK_COUPLE.bride, MOCK_COUPLE.groom, MOCK_GODPARENTS.first, MOCK_GODPARENTS.second];
  const weddingTable = page.locator("article.seat-table").filter({ hasText: ro("Wedding party") });
  const unseated = page.getByRole("complementary", { name: ro("Guests without a table") });

  await page.goto("/seating");
  await expect(weddingTable).toHaveCount(1);
  for (const name of party) await expect(weddingTable).toContainText(name);

  // Deleted: they have no table.
  await weddingTable.getByRole("button", { name: new RegExp(`^${ro("Delete")}: `) }).click();
  await expect(page.getByRole("status")).toContainText(ro("Table deleted."));
  await expect(weddingTable).toHaveCount(0);
  for (const name of party) await expect(unseated).toContainText(name);

  // A new wedding party table: they sit there without being moved.
  await expect(async () => {
    await page.getByRole("button", { name: ro("Add table") }).click();
    await expect(page.getByRole("dialog", { name: ro("Add table") })).toBeVisible({ timeout: 1000 });
  }).toPass();
  const addDialog = page.getByRole("dialog", { name: ro("Add table") });
  await addDialog.getByLabel(new RegExp(`^${ro("Table type")}`)).selectOption("wedding_party");
  await expect(addDialog.getByLabel(new RegExp(`^${ro("Seat capacity")}`))).toHaveValue("4");
  await addDialog.getByRole("button", { name: ro("Save details") }).click();
  await expect(addDialog).toBeHidden();
  await expect(page.getByRole("status")).toContainText(ro("Table added."));

  await expect(weddingTable).toHaveCount(1);
  await expect(weddingTable.locator(".seat-count")).toHaveText("4/4");
  // Always table 1.
  await expect(weddingTable.locator(".seat-table-name")).toHaveText(ro("Table {id}", { id: 1 }));
  for (const name of party) {
    await expect(weddingTable).toContainText(name);
    await expect(unseated).not.toContainText(name);
  }
  // They can't be moved off it.
  await expect(weddingTable.getByRole("button", { name: new RegExp(MOCK_COUPLE.bride) })).toBeDisabled();
});

test("seating: the wedding party table comes first and the parents' table second, even when added last", async ({
  page,
}) => {
  const tables = page.locator("article.seat-table");
  await page.goto("/seating");
  await expect(tables.first()).toContainText(ro("Wedding party"));

  await expect(async () => {
    await page.getByRole("button", { name: ro("Add table") }).click();
    await expect(page.getByRole("dialog", { name: ro("Add table") })).toBeVisible({ timeout: 1000 });
  }).toPass();
  const addDialog = page.getByRole("dialog", { name: ro("Add table") });
  await addDialog.getByLabel(new RegExp(`^${ro("Table type")}`)).selectOption("parents");
  await addDialog.getByRole("button", { name: ro("Save details") }).click();
  await expect(addDialog).toBeHidden();
  await expect(page.getByRole("status")).toContainText(ro("Table added."));

  await expect(tables.nth(0)).toContainText(ro("Wedding party"));
  await expect(tables.nth(1)).toContainText(ro("Parents"));
  await expect(tables.nth(2)).not.toContainText(ro("Parents"));
});

test("seating: when the wedding party table is gone, a line says so and brings it back", async ({ page }) => {
  const weddingTable = page.locator("article.seat-table").filter({ hasText: ro("Wedding party") });
  const missing = page.getByText(ro("The wedding party table is missing, so the couple and godparents have no seat."));
  await page.goto("/seating");
  await expect(weddingTable).toHaveCount(1);
  await expect(missing).toHaveCount(0);
  await weddingTable.getByRole("button", { name: new RegExp(`^${ro("Delete")}: `) }).click();
  await expect(missing).toBeVisible();
  await page.getByRole("button", { name: ro("Add it back") }).click();
  await expect(weddingTable.locator(".seat-count")).toHaveText("4/4");
  await expect(weddingTable).toContainText(MOCK_COUPLE.bride);
  await expect(missing).toHaveCount(0);
});
