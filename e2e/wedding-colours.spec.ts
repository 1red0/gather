import { expect, test, type Page } from "@playwright/test";

import { PALETTES, type Palette } from "../src/lib/domain/enums";
import { THEME_COLORS } from "../src/lib/palette";
import { addGuest, ro, rsvpLink, uniqueName } from "./helpers";

const rgb = (hex: string) => `rgb(${[1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(", ")})`;
const palette = (page: Page) => page.locator("html").getAttribute("data-palette");

test("the couple picks the wedding's colours, and guests see them", async ({ page, request, browser }, testInfo) => {
  const guest = await addGuest(request, uniqueName(testInfo, "Dana"));
  const link = await rsvpLink(request, guest.id);
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/settings");
  const names: Record<Palette, string> = { green: "Green", blue: "Blue", red: "Red", orange: "Orange" };
  const swatch = (name: Palette) => page.getByRole("radio", { name: ro(names[name]), exact: true });
  await expect(swatch("green")).toBeChecked();

  for (const name of PALETTES.slice(1)) {
    await expect(async () => {
      await swatch(name).click();
      await expect(swatch(name)).toBeChecked({ timeout: 500 });
    }).toPass();
    await expect(page.locator(".sidebar")).toHaveCSS("background-color", rgb(THEME_COLORS[name].light));
  }

  // Undo from the message goes back one pick.
  await page.getByRole("button", { name: ro("Undo"), exact: true }).click();
  await expect(swatch("red")).toBeChecked();
  await expect(page.locator(".sidebar")).toHaveCSS("background-color", rgb(THEME_COLORS.red.light));

  // Kept after a reload, before the server answers.
  await page.route("**/api/v1/palette", (route) => route.abort());
  await page.reload();
  expect(await palette(page)).toBe("red");

  // A guest's own phone, dark, not signed in: it has never seen the colours.
  const context = await browser.newContext({ ...testInfo.project.use, storageState: { cookies: [], origins: [] }, colorScheme: "dark" });
  const phone = await context.newPage();
  await phone.goto(link);
  await expect(phone.getByRole("heading", { level: 1 })).toContainText("Dana");
  await expect.poll(() => palette(phone)).toBe("red");
  expect(await phone.locator('meta[name="theme-color"]').first().getAttribute("content")).toBe(THEME_COLORS.red.dark);
  await context.close();
});
