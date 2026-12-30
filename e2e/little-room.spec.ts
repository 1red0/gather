/** Much larger text on a narrow screen, and a window with little height: everything still fits. */
import { expect, type Page, test } from "@playwright/test";

import { expectNoHorizontalScroll } from "./helpers";

const PAGES = ["/dashboard", "/guests", "/seating", "/expenses", "/tasks", "/event", "/calendar", "/settings"];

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
  const fixed = await page.evaluate(
    () =>
      [...document.querySelectorAll("body *")].filter((element) => {
        const { position, visibility, display } = getComputedStyle(element);
        const { height, top } = element.getBoundingClientRect();
        const shown = visibility === "visible" && display !== "none" && height > 40 && top < innerHeight;
        return shown && ["fixed", "sticky"].includes(position);
      }).length,
  );
  expect(fixed).toBe(0);
});
