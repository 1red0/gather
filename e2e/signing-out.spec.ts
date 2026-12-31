/** Signing out ends the session. */
import { expect, test } from "@playwright/test";
import { deviceOf, ro, menuButton } from "./helpers";

test("signing out ends the session", async ({ browser }, testInfo) => {
  // Its own session, so the other tests stay signed in.
  const context = await browser.newContext({ ...deviceOf(testInfo), storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  const { E2E_USER } = await import("./user");
  // The dashboard is still loading when they sign out: its answers come back refused, and nobody is asked to sign in again.
  const signedOut = page.waitForResponse(/\/api\/auth\/logout$/);
  await page.route(/\/api\/v1\/guests\?/, async (route) => {
    await signedOut;
    await route.continue();
  });
  await page.goto("/login");
  await page.getByLabel(ro("Username")).fill(E2E_USER.username);
  await page.getByLabel(ro("Password")).fill(E2E_USER.password);
  await page.getByRole("button", { name: ro("Sign in") }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // The name is there once the page is live: a click before that is lost.
  await expect(page.locator(".user-name")).toContainText(E2E_USER.username);
  const menu = menuButton(page);
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("button", { name: ro("Sign out") }).click();
  await expect(page).toHaveURL(/\/login/);

  // From there the public home page is one tap away.
  await page.getByRole("link", { name: ro("To the home page") }).click();
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(page.getByRole("link", { name: ro("Make an account") }).first()).toBeVisible();

  await page.goto("/guests");
  await expect(page).toHaveURL(/\/login\?next=%2Fguests$/);
  await context.close();
});
