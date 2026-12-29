import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, otherBrowser, ro } from "./helpers";
import { E2E_MASTER } from "./user";

test("API reference: opens from Settings, sends nothing elsewhere and keeps nothing in the browser", async ({
  browser,
}, testInfo) => {
  const context = await otherBrowser(browser, testInfo);
  const page = await context.newPage();
  expect((await page.request.post("/api/auth/login", { data: E2E_MASTER })).ok()).toBeTruthy();
  await page.goto("/settings");
  const { origin } = new URL(page.url());
  const elsewhere: string[] = [];
  page.on("request", (request) => {
    if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== origin) elsewhere.push(request.url());
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.getByRole("link", { name: ro("Open the API reference") }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Gather API" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: /test request/i })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  // What the privacy notice says about both has to stay true.
  expect(elsewhere).toEqual([]);
  expect(await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)])).toEqual([]);
  expect(errors).toEqual([]);
  // The app's colours, on what Scalar draws.
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.flatMap(({ id, nodes }) => nodes.map((node) => `${id}: ${node.target.join(" ")}`))).toEqual([]);

  await page.getByRole("link", { name: ro("Settings") }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await context.close();
});

test("API reference: is only for the master account", async ({ page }) => {
  await page.goto("/api-reference");
  await expect(page.getByText(ro("Only the master account can read the API reference"))).toBeVisible();
});
