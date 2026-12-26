import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, ro } from "./helpers";

/** The admin adds someone, who signs in with the temporary password and chooses their own; then they are removed, and added again with the account they have. */
test("members: a new person joins with a temporary password", async ({ page, browser }, testInfo) => {
  const username = `e2e-membru-${testInfo.project.name}-${testInfo.retry}`;
  await page.goto("/members");
  await page.getByRole("button", { name: ro("Add member") }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel(ro("Username")).fill(username);
  await dialog.getByLabel(ro("Role")).selectOption("editor");
  await dialog.getByLabel(ro("Can see receipts")).check();
  await expectNoHorizontalScroll(page);
  await dialog.getByRole("button", { name: ro("Add member") }).click();

  const message = await page.getByRole("textbox", { name: ro("Message to send") }).inputValue();
  expect(message).toContain(username);
  const password = /(\w{4}-){3}\w{4}/.exec(message)![0];
  await page.getByRole("dialog").getByRole("button", { name: ro("Close dialog") }).click();
  const row = page.getByRole("listitem", { name: username });
  await expect(row.getByLabel(ro("Role"))).toHaveValue("editor");
  await expect(row.getByLabel(ro("Can see receipts"))).toBeChecked();

  const { viewport, userAgent, hasTouch, isMobile, baseURL } = testInfo.project.use;
  const theirs = await browser.newContext({ viewport, userAgent, hasTouch, isMobile, baseURL, storageState: { cookies: [], origins: [] } });
  const other = await theirs.newPage();
  await other.goto("/login");
  await other.locator('input[name="username"]').fill(username);
  await other.locator('input[name="password"]').fill(password);
  await other.locator('button[type="submit"]').click();
  await expect(other).toHaveURL(/\/new-password$/);
  // The rest of the app sends them back here.
  await other.goto("/guests");
  await expect(other).toHaveURL(/\/new-password$/);
  await other.locator('input[name="new_password"]').fill("a password of my own");
  await other.locator('input[name="repeat_password"]').fill("a password of my own");
  await other.locator('button[type="submit"]').click();
  await expect(other).toHaveURL(/\/dashboard$/);
  // An editor has no Members page.
  await other.goto("/members");
  await expect(other.getByRole("heading", { name: ro("Only for admins") })).toBeVisible();
  // With a wedding of their own, their account outlives being removed from this one.
  expect((await other.request.post("/api/v1/weddings", { data: { name: username, date: null } })).ok()).toBeTruthy();

  const remove = async () => {
    await row.getByRole("button", { name: ro("Remove from the wedding") }).click();
    await page.getByRole("dialog").getByRole("button", { name: ro("Remove from the wedding") }).click();
    await expect(row).toHaveCount(0);
  };
  await remove();

  await page.getByRole("button", { name: ro("Add member") }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel(ro("Username")).fill(username);
  await dialog.getByRole("button", { name: ro("Add member") }).click();
  await expect(dialog.getByRole("status")).toContainText(username);
  await expectNoHorizontalScroll(page);
  await dialog.getByRole("button", { name: ro("Yes, add them") }).click();
  // No password to pass on: they have theirs.
  await expect(dialog).toHaveCount(0);
  await expect(row.getByLabel(ro("Role"))).toHaveValue("viewer");
  await other.goto("/weddings");
  await expect(other.getByRole("region", { name: ro("Shared with me") }).getByRole("listitem")).toHaveCount(1);
  await theirs.close();
  await remove();
});
