import { expect, test as setup } from "@playwright/test";

import { STORAGE_STATE } from "../playwright.config";
import { E2E_USER } from "./user";

/** Signs in once through the login page and saves the session for every test. */
setup("sign in", async ({ page }) => {
  await page.goto("/login");
  await page.locator('input[name="username"]').fill(E2E_USER.username);
  await page.locator('input[name="password"]').fill(E2E_USER.password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.context().storageState({ path: STORAGE_STATE });
});
