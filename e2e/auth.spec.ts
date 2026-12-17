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
