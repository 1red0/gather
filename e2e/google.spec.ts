import { expect, test, type BrowserContext } from "@playwright/test";

import { GOOGLE_CONFIRMED_COOKIE, GOOGLE_NEW_COOKIE } from "../src/server/auth/cookie";
import { CONFIRMED_MS, NEW_ACCOUNT_MS, seal } from "../src/server/auth/google";
import { expectNoHorizontalScroll, ro } from "./helpers";

// These tests start signed out. Google itself is never reached: the first
// stops at its door, the second starts from what the server remembers once
// Google has said who someone is.
test.use({ storageState: { cookies: [], origins: [] } });

/** As the server leaves the browser once Google has said who someone is. */
const backFromGoogle = (context: BrowserContext, url: string, account: { subject: string; email: string }) =>
  context.addCookies([
    {
      name: GOOGLE_NEW_COOKIE,
      value: seal(GOOGLE_NEW_COOKIE, { ...account, next: "/dashboard" }, NEW_ACCOUNT_MS),
      url,
    },
  ]);

test("the Google button leaves for Google, and comes back to this app", async ({ page, request }) => {
  await page.goto("/login?next=/guests");
  const button = page.getByRole("link", { name: ro("Continue with Google") });
  await expect(button).toHaveAttribute("href", "/api/auth/google");

  const answer = await request.get("/api/auth/google?next=/guests", { maxRedirects: 0 });
  expect(answer.status()).toBe(303);
  const google = new URL(answer.headers().location ?? "");
  expect(google.origin).toBe("https://accounts.google.com");
  expect(google.searchParams.get("redirect_uri")).toMatch(/^http:\/\/localhost:\d+\/api\/auth\/google\/callback$/);

  await page.goto("/login?google=cancelled");
  await expect(page.getByText(ro("You left Google before finishing. Nothing changed."))).toBeVisible();
});

test("someone new signs up with Google, then chooses a password and unlinks it", async ({
  page,
  context,
  baseURL,
}, testInfo) => {
  const name = `e2e.google.${testInfo.project.name}.${testInfo.retry}`;
  const email = `${name}@example.com`;
  await backFromGoogle(context, baseURL!, { subject: name, email });

  await page.goto("/sign-up/google");
  await expect(page.getByLabel(ro("Google account"))).toHaveValue(email);
  await expect(page.getByLabel(ro("Username"))).toHaveValue(name);
  await expectNoHorizontalScroll(page);

  // Whoever has an account already can link it instead, and change their mind.
  await page.getByRole("link", { name: ro("Sign in and link it") }).click();
  await expect(page.getByRole("heading", { name: ro("Link your Google account") })).toBeVisible();
  await expect(page.getByRole("link", { name: ro("Continue with Google") })).toBeHidden();
  await page.getByRole("link", { name: ro("Create an account") }).click();

  await page.getByRole("button", { name: ro("Create account") }).click();
  await expect(page).toHaveURL(/\/weddings$/);

  await page.goto("/settings");
  await expect(page.getByLabel(ro("Your email"))).toHaveValue(email);
  await expect(page.getByLabel(ro("Your email"))).not.toBeEditable();
  await expectNoHorizontalScroll(page);
  const unlink = page.getByRole("button", { name: ro("Unlink Google") });
  await expect(unlink).toBeDisabled();

  // Being signed in isn't enough to add a password: Google has to confirm it's them.
  await expect(page.getByRole("button", { name: ro("Confirm with Google") })).toBeVisible();
  await expect(page.locator('input[name="new_password"]')).toHaveCount(0);
  const { id } = (await (await page.request.get("/api/auth/me")).json()) as { id: number };
  await context.addCookies([
    {
      name: GOOGLE_CONFIRMED_COOKIE,
      value: seal(GOOGLE_CONFIRMED_COOKIE, { userId: id }, CONFIRMED_MS),
      url: baseURL!,
    },
  ]);
  await page.goto("/settings?google=confirmed");
  await expect(
    page.getByText(ro("Google confirmed it's you. You can now choose a password or delete your account.")),
  ).toBeVisible();
  await expect(page.locator('input[name="current_password"]')).toHaveCount(0);
  await page.locator('input[name="new_password"]').fill("a password of my own");
  await page.locator('input[name="repeat_password"]').fill("a password of my own");
  await page.getByRole("button", { name: ro("Save password") }).click();
  await expect(page.locator('input[name="current_password"]')).toBeVisible();

  await unlink.click();
  await expect(page.getByRole("button", { name: ro("Link Google") })).toBeVisible();
  await expect(page.getByLabel(ro("Your email"))).toBeEditable();

  // Nobody gets a second account with this email, whichever Google account it comes with.
  await context.clearCookies();
  await backFromGoogle(context, baseURL!, { subject: `${name}-2`, email });
  await page.goto("/sign-up/google");
  await expect(page.getByRole("heading", { name: ro("You already have an account") })).toBeVisible();
  await expect(page.getByRole("button", { name: ro("Create account") })).toHaveCount(0);
  await page.getByRole("link", { name: ro("Sign in and link it") }).click();
  await page.getByLabel(ro("Username")).filter({ visible: true }).fill(name);
  await page.locator('input[name="password"]').filter({ visible: true }).fill("a password of my own");
  await page.getByRole("button", { name: ro("Sign in and link") }).click();
  await expect(page).toHaveURL(/\/weddings$/);
  await page.goto("/settings");
  await expect(page.getByRole("button", { name: ro("Unlink Google") })).toBeEnabled();
});
