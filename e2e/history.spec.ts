import { expect, test } from "@playwright/test";

import { addGuest, expectNoHorizontalScroll, ro, unfold, uniqueName } from "./helpers";
import { MOCK_VENUES } from "./mock-data";

/** The history: taking changes back, and what it says when one can't be. */

test("history: a change that can't be taken back points at the newer one", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Oana");
  const { id } = await addGuest(request, name);
  for (const attends_church of [true, false])
    expect((await request.patch(`/api/v1/guests/${id}`, { data: { attends_church } })).ok()).toBeTruthy();

  await page.goto("/history");
  const edits = page.locator(".history-item").filter({ hasText: ro("Edited guest {a}", { a: name }) });
  await expect(edits).toHaveCount(2);
  await edits
    .first()
    .getByText(ro("{n} change", { n: 1 }))
    .click();
  await expect(edits.first()).toContainText(`${name}: ${ro("Invited to the church")}: ${ro("Yes")} → ${ro("No")}`);

  await edits
    .last()
    .getByRole("button", { name: ro("Revert") })
    .click();
  await expect(page.getByRole("status")).toContainText(name);
  await expect(edits.first()).toContainText(ro("Revert this one first."));
  await expectNoHorizontalScroll(page);
  await edits
    .first()
    .getByRole("button", { name: ro("Revert") })
    .click();
  await expect(page.getByRole("status")).toContainText(ro("Change reverted."));

  // Taking back that a guest was added erases them: it asks, by name.
  await page
    .locator(".history-item")
    .filter({ hasText: ro("Added guest {a}", { a: name }) })
    .getByRole("button", { name: ro("Revert") })
    .click();
  const asking = page.getByRole("dialog", { name: ro("Delete {name}?", { name }) });
  await expect(asking).toBeVisible();
  await asking.getByRole("button", { name: ro("Cancel") }).click();
});

test("venues: deleting the wedding's own restaurant asks first", async ({ page }) => {
  await page.goto("/venues");
  const { name } = MOCK_VENUES.restaurant;
  const row = page.getByRole("row").filter({ hasText: name });
  await row.getByRole("button", { name: ro("Delete") }).click();
  const asking = page.getByRole("dialog", { name: ro("Delete {name}?", { name }) });
  await expect(asking).toContainText(
    ro("Your wedding takes place here, and guests see it on their links. Deleting it takes it off both."),
  );
  await asking.getByRole("button", { name: ro("Cancel") }).click();
  await expect(row).toBeVisible();
});

test("history: a guest's own changes, from their form, then searched and filtered", async ({
  page,
  request,
}, testInfo) => {
  const [name, other] = [uniqueName(testInfo, "Ștefan"), uniqueName(testInfo, "Vlad")];
  await addGuest(request, name);
  await addGuest(request, other);
  const added = (who: string) => page.locator(".history-item").filter({ hasText: ro("Added guest {a}", { a: who }) });

  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  const row = await unfold(page.getByRole("row").filter({ hasText: name }).first());
  await row
    .getByRole("button", { name: new RegExp(`^${ro("Edit")}: `) })
    .first()
    .click();
  await page
    .getByRole("dialog")
    .getByRole("link", { name: ro("This guest's history") })
    .click();

  await expect(page).toHaveURL(/\/history\?guest=\d+$/);
  await expect(added(name)).toBeVisible();
  await expect(added(other)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: ro("Today") })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: ro("Remove filter {filter}", { filter: name }) }).click();
  await expect(added(other)).toBeVisible();

  // Without the diacritics, as most people type.
  await page.getByRole("searchbox").fill(name.replace("Ș", "s"));
  await expect(added(other)).toHaveCount(0);
  await expect(added(name)).toBeVisible();
  await page.getByLabel(ro("What was changed")).selectOption({ label: ro("Vendors and money") });
  await expect(page.getByRole("heading", { name: ro("No matches found") })).toBeVisible();
  await page.getByRole("button", { name: ro("Show everything") }).click();
  await expect(added(other)).toBeVisible();
});
