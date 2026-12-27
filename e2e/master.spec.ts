import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, openMenu, pickAction, ro, uniqueName } from "./helpers";
import { E2E_MASTER } from "./user";

/** With a session of its own: the other tests share theirs, and one session opens one wedding. */
test("master account: opens a wedding it isn't part of, makes an account and deletes it", async ({ browser }, testInfo) => {
  const { viewport, userAgent, hasTouch, isMobile, baseURL } = testInfo.project.use;
  const context = await browser.newContext({ viewport, userAgent, hasTouch, isMobile, baseURL, storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto("/login");
  await page.locator('input[name="username"]').fill(E2E_MASTER.username);
  await page.locator('input[name="password"]').fill(E2E_MASTER.password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/(weddings|dashboard)$/);

  await page.goto("/weddings");
  const couples = page.getByRole("region", { name: ro("All the others") }).getByRole("listitem").filter({ has: page.getByText(/: e2e$/) }).first();
  await expect(couples).toBeVisible();
  await expectNoHorizontalScroll(page);
  await couples.getByRole("button", { name: ro("Open"), exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/guests");
  await expect(page.getByRole("button", { name: ro("Add guest") })).toBeVisible();

  // The storage of a wedding of this test's own.
  const name = uniqueName(testInfo, "Spațiu");
  const made = await page.request.post("/api/v1/weddings", { data: { name } });
  const { id } = (await made.json()) as { id: number };
  await page.goto("/weddings");
  await expect(page.getByRole("region", { name: ro("Storage for receipts") })).toContainText(ro("Left to give"));
  const card = page.getByRole("listitem", { name });
  await expect(card).toContainText("128 MB");
  await pickAction(card, name, ro("Change the storage limit"));
  await page.getByRole("dialog").getByLabel(ro("Limit, in MB")).fill("64");
  await page.getByRole("dialog").getByRole("button", { name: ro("Save"), exact: true }).click();
  await expect(card).toContainText("64 MB");
  await expectNoHorizontalScroll(page);
  await page.goto("/settings");
  await expect(page.getByRole("region", { name: ro("Storage for receipts") })).toContainText("64 MB");
  await page.request.delete(`/api/v1/weddings/${id}`, { data: { name } });
  await page.goto("/dashboard");

  // A page of its own, in the menu.
  await (await openMenu(page)).getByRole("link", { name: ro("All accounts") }).click();
  await expect(page).toHaveURL(/\/accounts$/);
  const username = `e2e-cont-${testInfo.project.name}-${testInfo.retry}`;
  await page.getByRole("button", { name: ro("New account") }).click();
  await page.getByRole("dialog").getByLabel(ro("Username")).fill(username);
  await page.getByRole("dialog").getByRole("button", { name: ro("Create") }).click();
  await expect(page.getByRole("textbox", { name: ro("Message to send") })).toHaveValue(new RegExp(username));
  await page.getByRole("dialog").getByRole("button", { name: ro("Close dialog") }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const row = page.getByRole("listitem", { name: username });
  await expect(row).toContainText(ro("In no wedding"));
  await pickAction(row, username, ro("Add an email"));
  await page.getByRole("dialog").getByLabel(ro("Email")).fill(`${username}@example.com`);
  await page.getByRole("dialog").getByRole("button", { name: ro("Save"), exact: true }).click();
  await expect(row).toContainText(`${username}@example.com`);
  await expectNoHorizontalScroll(page);
  await page.getByRole("searchbox", { name: ro("Search accounts") }).fill(username);
  await expect(page.getByRole("listitem", { name: E2E_MASTER.username })).toHaveCount(0);
  await pickAction(row, username, ro("Delete the account"));
  await page.getByRole("dialog").getByRole("button", { name: ro("Delete the account") }).click();
  await expect(row).toHaveCount(0);
  await context.close();
});
