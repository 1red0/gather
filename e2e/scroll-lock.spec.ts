import { expect, test, type Page } from "@playwright/test";

import { openMenu, ro } from "./helpers";

const scrollTop = (page: Page) => page.evaluate(() => window.scrollY);

/** Tries to scroll the page with the pointer over `x`, `y`, and says how far it is afterwards. */
async function scrollAt(page: Page, x: number, y: number) {
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, 300);
  // Scrolling happens a moment after the wheel turns.
  await page.waitForTimeout(400);
  return scrollTop(page);
}

test("the page stays put behind an open dialog", async ({ page, isMobile }) => {
  await page.goto("/guests");
  const add = page.getByRole("button", { name: ro("Add guest") }).first();
  await expect(add).toBeVisible();
  // Room to scroll, however few guests there are.
  await page.addStyleTag({ content: "main { min-height: 3000px; }" });
  await page.evaluate(() => window.scrollTo(0, 40));
  await add.click();
  const dialog = page.getByRole("dialog", { name: ro("Add guest") });
  await expect(dialog).toBeVisible();
  const before = await scrollTop(page);

  // Playwright can't turn a wheel or drag a finger on the iPhone.
  if (isMobile) {
    await expect(page.locator("html")).toHaveCSS("overflow-y", "hidden");
  } else {
    // Beside the dialog, over it, and past its end.
    expect(await scrollAt(page, 5, 400)).toBe(before);
    for (let turn = 0; turn < 5; turn += 1) expect(await scrollAt(page, 640, 400)).toBe(before);
    expect(await dialog.evaluate((element) => element.scrollTop), "the dialog itself scrolls").toBeGreaterThan(0);
  }

  await dialog.getByRole("button", { name: ro("Close dialog") }).click();
  await expect(dialog).toBeHidden();
  expect(await scrollTop(page)).toBe(before);
  await expect(page.locator("html")).toHaveCSS("overflow-y", "visible");
  if (!isMobile) expect(await scrollAt(page, 640, 400)).toBeGreaterThan(before);
});

test("the page stays put behind the phone's menu", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the menu is always open on desktop");
  await page.goto("/guests");
  await openMenu(page);
  await expect(page.locator("html")).toHaveCSS("overflow-y", "hidden");
  await page.keyboard.press("Escape");
  await expect(page.locator("html")).toHaveCSS("overflow-y", "visible");
});
