import { expect, test } from "@playwright/test";

import { ro } from "./helpers";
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
