import { expect, test, type Page } from "@playwright/test";

import { LETTERING_NAMES, LOOK_NAMES, MATERIAL_NAMES } from "../src/shared/appearance/look-names";
import { PALETTES, type Palette } from "../src/shared/domain/enums";
import { THEME_COLORS } from "../src/shared/appearance/palette";
import { deviceOf, addGuest, ro, rsvpLink, uniqueName } from "./helpers";

const rgb = (hex: string) => `rgb(${[1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(", ")})`;
const palette = (page: Page) => page.locator("html").getAttribute("data-palette");
const look = (page: Page) => page.locator("html").getAttribute("data-look");

// One after the other: all of these are kept in the same row, and Undo refuses once somebody changed it again.
test.describe.configure({ mode: "default" });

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
  const context = await browser.newContext({
    ...deviceOf(testInfo),
    storageState: { cookies: [], origins: [] },
    colorScheme: "dark",
  });
  const phone = await context.newPage();
  await phone.goto(link);
  await expect(phone.getByRole("heading", { level: 1 })).toContainText("Dana");
  await expect.poll(() => palette(phone)).toBe("red");
  expect(await phone.locator('meta[name="theme-color"]').first().getAttribute("content")).toBe(THEME_COLORS.red.dark);
  await context.close();
});

test("the couple picks how the app is decorated, and can take it back", async ({ page }) => {
  await page.goto("/settings");
  const choice = (name: keyof typeof LOOK_NAMES) =>
    page.getByRole("radio", { name: ro(LOOK_NAMES[name]), exact: true });
  await expect(choice("vine-numbers")).toBeChecked();
  const desktop = page.viewportSize()!;

  // Every pick shows its own plants and none of the others'.
  for (const [name, plant] of [
    ["leaves", ".menu-leaves"],
    ["save-the-date", ".page-flowers.art-wide"],
    ["plain", null],
    ["vine", ".menu-vine"],
  ] as const) {
    await expect(async () => {
      await choice(name).click();
      await expect(choice(name)).toBeChecked({ timeout: 500 });
    }).toPass();
    for (const other of [".menu-leaves", ".page-flowers.art-wide", ".menu-vine"])
      await expect(page.locator(other)).toBeVisible({ visible: other === plant });
    // On a phone it is cut off by the edge of the screen, never making the page wider.
    await page.setViewportSize({ width: 360, height: 740 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBe(360);
    await page.setViewportSize(desktop);
  }

  // Undo from the message goes back one pick, to the look without plants.
  await page.getByRole("button", { name: ro("Undo"), exact: true }).click();
  await expect(choice("plain")).toBeChecked();

  // Kept after a reload, before the server answers; numbers are bars again.
  await page.route("**/api/v1/look", (route) => route.abort());
  await page.goto("/dashboard");
  expect(await look(page)).toBe("plain");
  await expect(page.locator(".seat-track").first()).toBeVisible();
  await expect(page.locator(".seat-stem")).toHaveCount(0);
});

test("the couple picks the letters of the titles and the material, apart from the look", async ({ page }) => {
  await page.goto("/settings");
  const pick = async (name: string) => {
    const choice = page.getByRole("radio", { name: ro(name), exact: true });
    await expect(async () => {
      await choice.click();
      await expect(choice).toBeChecked({ timeout: 500 });
    }).toPass();
  };
  const title = page.getByRole("heading", { level: 1 });
  const script = /Gather Script/;

  const card = page.locator(".settings-panel").first();
  const painted = /grain/;

  // The Save the Date look leaves the letters and the material alone.
  await pick(LOOK_NAMES["save-the-date"]);
  await expect(title).not.toHaveCSS("font-family", script);
  await expect(card).not.toHaveCSS("background-image", painted);
  await pick(LETTERING_NAMES.script);
  await pick(MATERIAL_NAMES.watercolour);
  await expect(title).toHaveCSS("font-family", script);
  await pick(LOOK_NAMES.vine);
  await expect(title).toHaveCSS("font-family", script);
  await expect(card).toHaveCSS("background-image", painted);
  await expect(page.getByRole("heading", { level: 2 }).first()).not.toHaveCSS("font-family", script);

  // More text, then all of it. What is pressed or filled in stays plain.
  const link = page.getByRole("link", { name: ro("Guests"), exact: true }).first();
  await pick(LETTERING_NAMES["script-more"]);
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveCSS("font-family", script);
  await expect(link).not.toHaveCSS("font-family", script);
  await pick(LETTERING_NAMES["script-all"]);
  await expect(link).toHaveCSS("font-family", script);
  await expect(page.getByRole("button", { name: ro("Save email") })).not.toHaveCSS("font-family", script);
  await expect(page.locator('input[type="email"]').first()).not.toHaveCSS("font-family", script);

  // Kept on other pages, before the server answers.
  await page.route(/\/api\/v1\/(lettering|material)$/, (route) => route.abort());
  await page.goto("/dashboard");
  await expect(title).toHaveCSS("font-family", script);
  await expect(page.locator(".metric-card").first()).toHaveCSS("background-image", painted);
  await page.unroute(/\/api\/v1\/(lettering|material)$/);

  await page.goto("/settings");
  await pick(LETTERING_NAMES.simple);
  await expect(title).not.toHaveCSS("font-family", script);
  await pick(MATERIAL_NAMES.smooth);
  await expect(card).not.toHaveCSS("background-image", painted);
});
