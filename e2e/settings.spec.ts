import { expect, test, type Page } from "@playwright/test";

import { ro } from "./helpers";
import { passwordUser } from "./user";

// Signs in with its own account: a password change ends the account's other sessions.
test.use({ storageState: { cookies: [], origins: [] } });

async function signIn(page: Page, username: string, password: string) {
  await page.goto("/login?next=/settings");
  await page.locator('input[name="username"]').fill(username);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
}

test("a person changes their own password and stays signed in", async ({ page, browser }, testInfo) => {
  const { username, password } = passwordUser(testInfo.project.name, testInfo.retry);
  const newPassword = `changed ${password}`;
  await signIn(page, username, password);
  await expect(page).toHaveURL(/\/settings$/);

  const current = page.locator('input[name="current_password"]');
  const next = page.locator('input[name="new_password"]');
  const repeat = page.locator('input[name="repeat_password"]');
  const submit = page.getByRole("button", { name: ro("Change password") });

  await current.fill("not the password");
  await next.fill(newPassword);
  await repeat.fill("something else entirely");
  await submit.click();
  await expect(page.getByText(ro("The two new passwords are not the same."))).toBeVisible();

  await repeat.fill(newPassword);
  await submit.click();
  await expect(page.getByText(ro("Current password is incorrect"))).toBeVisible();
  await expect(current).toBeFocused();

  await current.fill(password);
  await submit.click();
  await expect(page.getByText(ro("Password changed. Other devices were signed out."))).toBeVisible();
  await expect(current).toHaveValue("");

  // Still signed in here; on another device only the new password works.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ro("Settings"));
  const otherDevice = await browser.newContext();
  const otherPage = await otherDevice.newPage();
  await signIn(otherPage, username, password);
  await expect(otherPage.getByText(ro("Incorrect username or password"))).toBeVisible();
  await signIn(otherPage, username, newPassword);
  await expect(otherPage).toHaveURL(/\/settings$/);
  await otherDevice.close();
});
