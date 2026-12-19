import { expect, test } from "@playwright/test";

import { ro } from "./helpers";
import { MOCK_COUPLE, MOCK_GODPARENTS } from "./mock-data";

/**
 * The couple and godparents always sit at the wedding party table. Deleting
 * it and adding a new one seats them there again at once.
 *
 * It deletes the shared mock wedding party table, so it runs on its own after
 * the other tests (the "wedding-party" project in playwright.config.ts).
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
  for (const name of party) {
    await expect(weddingTable).toContainText(name);
    await expect(unseated).not.toContainText(name);
  }
  // They can't be moved off it.
  await expect(weddingTable.getByRole("button", { name: new RegExp(MOCK_COUPLE.bride) })).toBeDisabled();
});
