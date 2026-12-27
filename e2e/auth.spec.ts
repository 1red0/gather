import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, ro, uniqueName } from "./helpers";
import { E2E_USER } from "./user";

// These tests start signed out.
test.use({ storageState: { cookies: [], origins: [] } });

test("pages need a sign-in and come back after it", async ({ page }) => {
  await page.goto("/guests");
  await expect(page).toHaveURL(/\/login\?next=%2Fguests$/);

  await page.getByLabel(ro("Username")).fill(E2E_USER.username);
  await page.getByLabel(ro("Password")).fill(E2E_USER.password);
  await page.getByRole("button", { name: ro("Sign in") }).click();

  await expect(page).toHaveURL(/\/guests$/);
  await expect(page.getByRole("heading", { name: ro("Guests"), level: 1 })).toBeVisible();
});

test("a wrong password is refused", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel(ro("Username")).fill(E2E_USER.username);
  await page.getByLabel(ro("Password")).fill("not the password");
  await page.getByRole("button", { name: ro("Sign in") }).click();

  await expect(page.getByText(ro("Incorrect username or password"))).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel(ro("Password"))).toHaveValue("");
});

test("the API answers 401 without a session", async ({ request }) => {
  expect((await request.get("/api/v1/guests")).status()).toBe(401);
});

test("the sign-in button waits for the page's script, so the password never lands in the address", async ({ page }) => {
  // Hold back the app's scripts: the page stays as the server sent it.
  await page.route("**/_next/static/**/*.js", (route) => route.abort());
  await page.goto("/login");
  await page.getByLabel(ro("Username")).fill(E2E_USER.username);
  await page.getByLabel(ro("Password")).fill(E2E_USER.password);
  await expect(page.getByRole("button", { name: ro("Sign in") })).toBeDisabled();
  await page.getByLabel(ro("Password")).press("Enter");
  await expect(page).toHaveURL(/\/login$/);
});

test("what was typed before the page's script ran is what gets sent", async ({ page }) => {
  // Hold the app's scripts back while typing, like a slow phone or autofill.
  let release!: () => void;
  const scriptsMayLoad = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/_next/static/**/*.js", async (route) => {
    await scriptsMayLoad;
    await route.continue();
  });
  await page.goto("/login", { waitUntil: "commit" });
  await page.getByLabel(ro("Username")).fill(E2E_USER.username);
  await page.getByLabel(ro("Password")).fill(E2E_USER.password);
  release();

  await page.getByRole("button", { name: ro("Sign in") }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("someone new makes an account and their first wedding", async ({ page }, testInfo) => {
  const username = `e2e-nou-${testInfo.project.name}-${testInfo.retry}`;
  await page.goto("/login");
  await page.getByRole("link", { name: ro("Create an account") }).click();
  await expect(page).toHaveURL(/\/sign-up$/);
  await expectNoHorizontalScroll(page);

  // The sign-in form the link was on stays in the page, hidden.
  const form = page.locator("form").filter({ visible: true });
  await form.getByLabel(ro("Username")).fill(E2E_USER.username);
  await form.getByLabel(ro("Email")).fill(`${username}@example.com`);
  await form.locator('input[name="password"]').fill("a password of my own");
  await form.getByLabel(ro("Repeat the password")).fill("something else");
  const create = page.getByRole("button", { name: ro("Create account") });
  await create.click();
  await expect(page.getByText(ro("The two passwords are not the same."))).toBeVisible();
  await form.getByLabel(ro("Repeat the password")).fill("a password of my own");
  await create.click();
  await expect(page.getByText(ro("This username is taken. Choose another one."))).toBeVisible();
  await form.getByLabel(ro("Username")).fill(username);
  await create.click();

  await expect(page).toHaveURL(/\/weddings$/);
  await page.getByRole("button", { name: ro("New wedding") }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(ro("Name")).fill(uniqueName(testInfo, "Nunta"));
  await dialog.getByRole("button", { name: ro("Create") }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("the privacy notice opens beside the sign-up form, signed out", async ({ page }) => {
  await page.goto("/sign-up");
  await page.getByLabel(ro("Username")).fill("someone");
  const opened = page.waitForEvent("popup");
  await page.getByRole("link", { name: ro("Your data and privacy (GDPR)") }).click();
  const notice = await opened;
  await expect(notice.getByRole("heading", { level: 1 })).toHaveText(ro("Data and privacy"));
  await expectNoHorizontalScroll(notice);
  await expect(page.getByLabel(ro("Username"))).toHaveValue("someone");
});
