import { expect, test, type Page } from "@playwright/test";

import { deviceOf, addGuest, expectNoHorizontalScroll, ro, rsvpLink, uniqueName } from "./helpers";

/** 0 is black, 255 is white. */
async function backgroundBrightness(page: Page, selector: string): Promise<number> {
  const colour = await page
    .locator(selector)
    .first()
    .evaluate((element) => getComputedStyle(element).backgroundColor);
  const [r = 0, g = 0, b = 0] = colour.match(/[\d.]+/g)!.map(Number);
  return (r + g + b) / 3;
}

/** The colour the browser gives its own bars, for the theme the device is in. */
async function barColour(page: Page): Promise<string | undefined> {
  return page.evaluate(
    () =>
      [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].find(
        (meta) => matchMedia(meta.media).matches,
      )?.content,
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

test("a guest's invitation is dark on a dark phone, until they pick light", async ({ request, browser }, testInfo) => {
  const guest = await addGuest(request, uniqueName(testInfo, "Dana"));
  const link = await rsvpLink(request, guest.id);

  // The guest's own phone: not signed in.
  const context = await browser.newContext({
    ...deviceOf(testInfo),
    storageState: { cookies: [], origins: [] },
    colorScheme: "dark",
  });
  const page = await context.newPage();
  await page.goto(link);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Dana");
  expect(await backgroundBrightness(page, ".rsvp-card")).toBeLessThan(60);
  await expectNoHorizontalScroll(page);

  const light = page.getByRole("radio", { name: ro("Light"), exact: true });
  await expect(async () => {
    await light.click();
    await expect(light).toBeChecked({ timeout: 500 });
  }).toPass();
  expect(await backgroundBrightness(page, ".rsvp-card")).toBeGreaterThan(200);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Dana");
  await expect(light).toBeChecked();
  expect(await backgroundBrightness(page, ".rsvp-card")).toBeGreaterThan(200);
  await context.close();
});

test("Settings: Light and Dark win over the device, System follows it again", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/settings");
  // Not the same choice in the menu, beside RO / EN.
  const option = (name: string) => page.getByRole("main").getByRole("radio", { name: ro(name), exact: true });
  await expect(option("System")).toBeChecked();

  // Retried: a tap before the page's script runs does nothing.
  await expect(async () => {
    await option("Dark").click();
    await expect(option("Dark")).toBeChecked({ timeout: 500 });
  }).toPass();
  expect(await backgroundBrightness(page, "body")).toBeLessThan(60);
  const darkBars = await barColour(page);

  // Remembered on this device, on every page.
  await page.goto("/dashboard");
  await expect(page.locator(".insight-panel").first()).toBeVisible();
  expect(await backgroundBrightness(page, "body")).toBeLessThan(60);
  expect(await barColour(page)).toBe(darkBars);

  await page.goto("/settings");
  await expect(option("Dark")).toBeChecked();
  await option("Light").click();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(option("Light")).toBeChecked();
  expect(await backgroundBrightness(page, "body")).toBeGreaterThan(200);
  expect(await barColour(page)).not.toBe(darkBars);

  await option("System").click();
  await expect.poll(() => backgroundBrightness(page, "body")).toBeLessThan(60);
});
