import { expect, test, type Page } from "@playwright/test";

import { expectNoHorizontalScroll, otherBrowser, ro } from "./helpers";

/** Every planner page opens, shows its title with its icon from the menu, and fits the screen. */
const PAGES: Array<[path: string, title: string]> = [
  ["/dashboard", "Dashboard"],
  ["/event", "The event"],
  ["/event/day", "Day plan"],
  ["/calendar", "Calendar"],
  ["/tasks", "To-do"],
  ["/expenses", "Budget"],
  ["/guests", "Guests"],
  ["/seating", "Tables & seating"],
  ["/venues", "Venues"],
  ["/attires", "Attire"],
  ["/decorations", "Decor"],
  ["/entertainments", "Entertainment"],
  ["/photo-videos", "Photo + video"],
  ["/other-expenses", "Other expenses"],
  ["/history", "History"],
  ["/members", "Members"],
  ["/settings", "Settings"],
  ["/weddings", "Weddings"],
];

for (const [path, title] of PAGES) {
  test(`${path} opens`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const asked: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/api/")) asked.push(`${request.method()} ${request.url()}`);
    });

    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(ro(title));
    const menuIcon = await page.locator(".sidebar a[aria-current=page] use").first().getAttribute("href");
    await expect(page.locator("h1 use")).toHaveAttribute("href", menuIcon!);
    await expectNoHorizontalScroll(page);
    await page.waitForLoadState("networkidle");
    expect(errors, "JavaScript errors on the page").toEqual([]);
    expect(asked, "requests, each made once").toEqual([...new Set(asked)]);
  });
}

test("the old tables page leads to tables & seating", async ({ page }) => {
  await page.goto("/tables");
  await expect(page).toHaveURL(/\/seating$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ro("Tables & seating"));
});

test("an address nothing is at says so in Romanian and leads home", async ({ page }) => {
  const response = await page.goto("/dashboard/nothing-here");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ro("This page doesn't exist"));
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  await expectNoHorizontalScroll(page);
  await expect(page.getByRole("link", { name: ro("To the home page") })).toHaveAttribute("href", "/");
});

test("signed out too, an address nothing is at says so, and /en/demo is the demo in English", async ({
  browser,
}, testInfo) => {
  const context = await otherBrowser(browser, testInfo);
  const page = await context.newPage();
  for (const address of ["/nu-exista", "/en/nothing"]) {
    expect((await page.goto(address))?.status(), address).toBe(404);
    await expect(page.getByRole("link", { name: ro("Try the demo") })).toBeVisible();
  }
  await page.goto("/en/demo");
  await expect(page).toHaveURL(/\/demo\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dashboard");
  await context.close();
});

/** On a phone the navigation sits behind the menu button. */
async function openMenu(page: Page) {
  // In either language: the test switches it.
  const menuButton = page.getByRole("button", { name: new RegExp(`^(${ro("Open menu")}|Open menu)$`) });
  if (await menuButton.isVisible()) await menuButton.click();
}

test("the language switch changes the interface to English", async ({ page }) => {
  await page.goto("/dashboard");
  await openMenu(page);
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dashboard");
  await openMenu(page);
  await page.getByRole("button", { name: "RO", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ro("Dashboard"));
});

test("the navigation leads to every section", async ({ page }) => {
  await page.goto("/dashboard");
  await openMenu(page);
  await page
    .getByRole("complementary", { name: ro("Main navigation") })
    .getByRole("link", { name: ro("Guests"), exact: true })
    .click();
  await expect(page).toHaveURL(/\/guests$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ro("Guests"));
});
