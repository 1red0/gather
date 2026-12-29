/** Signing out ends the session. */
import { expect, test } from "@playwright/test";
import { deviceOf, ro } from "./helpers";

test("signing out ends the session", async ({ browser }, testInfo) => {
  // Its own session, so the other tests stay signed in.
  const context = await browser.newContext({ ...deviceOf(testInfo), storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  const { E2E_USER } = await import("./user");
  await page.goto("/login");
  await page.getByLabel(ro("Username")).fill(E2E_USER.username);
  await page.getByLabel(ro("Password")).fill(E2E_USER.password);
  await page.getByRole("button", { name: ro("Sign in") }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  const menu = page.getByRole("button", { name: ro("Open menu") });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("button", { name: ro("Sign out") }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/guests");
  await expect(page).toHaveURL(/\/login\?next=%2Fguests$/);
  await context.close();
});
