/** Much larger text on a narrow screen, and a window with little height: everything still fits. */
import { expect, type Page, test } from "@playwright/test";

import { expectNoHorizontalScroll, ro } from "./helpers";

const PAGES = [
  "/dashboard",
  "/guests",
  "/seating",
  "/expenses",
  "/tasks",
  "/event",
  "/calendar",
  "/invitation",
  "/settings",
];

/** What someone picks as text size in the browser's settings: only Chromium lets a test change it. */
async function setTextSize(page: Page, standard: number) {
  const browser = await page.context().newCDPSession(page);
  await browser.send("Page.setFontSizes", { fontSizes: { standard, fixed: standard } });
}

test("text at twice its size fits a screen of 320 px", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium can be told a text size");
  test.slow();
  await page.setViewportSize({ width: 320, height: 640 });
  await setTextSize(page, 32);
  for (const address of PAGES) {
    await page.goto(address);
    const title = page.getByRole("heading", { level: 1 });
    await expect(title).toBeVisible();
    expect(await title.evaluate((element) => parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThan(30);
    await test.step(address, () => expectNoHorizontalScroll(page));
  }
});

test("in a low window, no bar covers what is read", async ({ page }) => {
  await page.setViewportSize({ width: 341, height: 192 });
  await page.goto("/guests");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // Scrolled down, what is at the window's edges moves with the page.
  const covering = await page.evaluate(() => {
    window.scrollTo(0, 300);
    const stays = (element: Element | null): boolean =>
      element !== null &&
      (["fixed", "sticky"].includes(getComputedStyle(element).position) || stays(element.parentElement));
    return [5, innerHeight - 5].filter((y) => stays(document.elementFromPoint(innerWidth / 2, y)));
  });
  expect(covering).toEqual([]);
});

test("in a low laptop window the switches and signing out stay in sight", async ({ page, isMobile }) => {
  test.skip(isMobile, "the phone's menu slides in");
  await page.setViewportSize({ width: 1366, height: 600 });
  await page.goto("/settings");
  const menu = page.getByRole("complementary", { name: ro("Main navigation") });
  await expect(menu.getByRole("button", { name: ro("Sign out") })).toBeInViewport({ ratio: 1 });
  await expect(menu.getByRole("radiogroup", { name: ro("Currency") })).toBeInViewport({ ratio: 1 });
  // The open page's own link too, although it is the last one.
  await expect(menu.getByRole("link", { name: ro("Settings") })).toBeInViewport({ ratio: 1 });
  await expect(menu.getByRole("link", { name: ro("Dashboard") })).not.toBeInViewport();
});
