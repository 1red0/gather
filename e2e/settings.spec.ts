import { expect, test, type Page } from "@playwright/test";

import { expectNoHorizontalScroll, ro, uniqueName } from "./helpers";
import { E2E_USER, emailUser, leavingUser, passwordUser, renamedUser } from "./user";

// Signs in with its own account: a password change ends the account's other sessions.
test.use({ storageState: { cookies: [], origins: [] } });

async function signIn(page: Page, username: string, password: string) {
  await page.goto("/login?next=/settings");
  await page.locator('input[name="username"]').fill(username);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
}

test("an account without an email is asked for one until it has it", async ({ page }, testInfo) => {
  const { username, password } = emailUser(testInfo.project.name, testInfo.retry);
  await signIn(page, username, password);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ro("Settings"));
  await page.goto("/dashboard");
  await page.getByRole("link", { name: ro("Open Settings") }).click();
  const email = page.getByLabel(ro("Your email"));
  await email.fill("not an email");
  await page.getByRole("button", { name: ro("Save email") }).click();
  await expect(page.getByText(ro("Enter a valid email address"))).toBeVisible();
  await email.fill(`${username}@example.com`);
  await page.getByRole("button", { name: ro("Save email") }).click();
  await expect(page.getByText(ro("Email saved."))).toBeVisible();

  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ro("Dashboard"));
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("link", { name: ro("Open Settings") })).toHaveCount(0);
});

test("a person changes their own username, to one nobody has", async ({ page, browser }, testInfo) => {
  const { username, password } = renamedUser(testInfo.project.name, testInfo.retry);
  await signIn(page, username, password);
  const field = page.getByLabel(ro("Your username"));
  const submit = page.getByRole("button", { name: ro("Save username") });
  await expect(field).toHaveValue(username);
  await field.fill(E2E_USER.username);
  await submit.click();
  await expect(page.getByText(ro("This username is taken. Choose another one."))).toBeVisible();
  await expect(field).toBeFocused();

  const renamed = `${username}-nou`;
  await field.fill(renamed.toUpperCase());
  await submit.click();
  await expect(page.getByText(ro("Username saved."))).toBeVisible();
  await expect(field).toHaveValue(renamed);

  // On another device the new one signs in.
  const otherDevice = await browser.newContext();
  const otherPage = await otherDevice.newPage();
  await signIn(otherPage, renamed, password);
  await expect(otherPage.getByLabel(ro("Your username"))).toHaveValue(renamed);
  await otherDevice.close();
});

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

test("a person deletes their own account, with the wedding only they manage", async ({ page }, testInfo) => {
  const { username, password } = leavingUser(testInfo.project.name, testInfo.retry);
  await signIn(page, username, password);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ro("Settings"));
  const name = uniqueName(testInfo, "Nunta de șters");
  await page.request.post("/api/v1/weddings", { data: { name } });
  await page.getByRole("button", { name: ro("Delete my account") }).click();
  const dialog = page.getByRole("dialog");
  // Nobody else could look after it.
  await expect(dialog.getByRole("checkbox", { name })).toBeChecked();
  await expect(dialog.getByRole("checkbox", { name })).toBeDisabled();
  await expectNoHorizontalScroll(page);
  const submit = dialog.getByRole("button", { name: ro("Delete my account") });
  await dialog.getByLabel(ro("Current password")).fill("not the password");
  await submit.click();
  await expect(dialog.getByRole("alert")).toHaveText(ro("Current password is incorrect"));
  await dialog.getByLabel(ro("Current password")).fill(password);
  await submit.click();
  await expect(page).toHaveURL(/\/login$/);

  await page.locator('input[name="username"]').fill(username);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await expect(page.getByText(ro("Incorrect username or password"))).toBeVisible();
});
