import { expect, test, type Page } from "@playwright/test";

import { addGuest, rsvpLink, uniqueName } from "./helpers";

/** 0 is black, 255 is white. */
async function backgroundBrightness(page: Page, selector: string): Promise<number> {
  const colour = await page.locator(selector).first().evaluate((element) => getComputedStyle(element).backgroundColor);
  const [r, g, b] = colour.match(/[\d.]+/g)!.map(Number);
  return (r + g + b) / 3;
}

/** The colour the browser gives its own bars, for the theme the device is in. */
async function barColour(page: Page): Promise<string | undefined> {
  return page.evaluate(
    () => [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].find((meta) => matchMedia(meta.media).matches)?.content,
  );
}

test("the app follows the device's light or dark setting", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/dashboard");
  await expect(page.locator(".insight-panel").first()).toBeVisible();
  expect(await backgroundBrightness(page, "body")).toBeLessThan(60);
  expect(await backgroundBrightness(page, ".insight-panel")).toBeLessThan(60);
  const dark = await barColour(page);

  // Changes while the app is open, as when the phone turns dark in the evening.
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => backgroundBrightness(page, "body")).toBeGreaterThan(200);
  expect(await backgroundBrightness(page, ".insight-panel")).toBeGreaterThan(200);
  expect(await barColour(page)).not.toBe(dark);
});

test("a guest's invitation is dark on a dark phone", async ({ request, browser }, testInfo) => {
  const guest = await addGuest(request, uniqueName(testInfo, "Dana"));
  const link = await rsvpLink(request, guest.id);

  // The guest's own phone: not signed in.
  const context = await browser.newContext({ ...testInfo.project.use, storageState: { cookies: [], origins: [] }, colorScheme: "dark" });
  const page = await context.newPage();
  await page.goto(link);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Dana");
  expect(await backgroundBrightness(page, ".rsvp-card")).toBeLessThan(60);
  await context.close();
});
