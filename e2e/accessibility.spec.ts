import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** Every page keeps to WCAG 2.1 AA as far as a program can tell: names, roles, contrast. */
const PAGES = [
  "/dashboard",
  "/event",
  "/calendar",
  "/tasks",
  "/event/day",
  "/expenses",
  "/guests",
  "/invitation",
  "/seating",
  "/venues",
  "/attires",
  "/decorations",
  "/entertainments",
  "/photo-videos",
  "/other-expenses",
  "/history",
  "/members",
  "/settings",
  "/weddings",
];
const OPEN_PAGES = ["/", "/en", "/login", "/privacy"];
const RULES = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

/** What is wrong on the page, one line for each element, so a failure says where to look. */
async function problems(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(RULES).analyze();
  return violations.flatMap(({ id, nodes }) => nodes.map((node) => `${id}: ${node.target.join(" ")}`));
}

async function expectAccessible(page: Page, path: string) {
  // Nothing half faded in: a colour in the middle of an animation has no contrast yet.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(await problems(page)).toEqual([]);
}

for (const path of PAGES) {
  test(`${path} is accessible`, ({ page }) => expectAccessible(page, path));
}

test.describe("without signing in", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const path of OPEN_PAGES) {
    test(`${path} is accessible`, ({ page }) => expectAccessible(page, path));
  }
});
