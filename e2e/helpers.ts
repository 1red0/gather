import fs from "node:fs";

import { expect, type APIRequestContext, type Locator, type Page, type TestInfo } from "@playwright/test";

import { ro as romanian } from "../src/lib/i18n/ro";

/**
 * A made-up, realistic-length name no other test (or browser) uses, so tests
 * can run side by side: "Radu Test a1b2c3".
 */
export function uniqueName(testInfo: TestInfo, first: string): string {
  const id = `${testInfo.project.name}|${testInfo.testId}|${testInfo.retry}|${Date.now()}|${Math.random()}`;
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `${first} Test ${hash.toString(36)}`;
}

/** Adds a guest through the API, as the signed-in couple. */
export async function addGuest(request: APIRequestContext, name: string, extra: Record<string, unknown> = {}) {
  const response = await request.post("/api/v1/guests", {
    data: { name, guest_type: "friend", guest_side: "bride", menu_type: "standard", ...extra },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()) as { id: number; name: string };
}

/** The guest's private RSVP link, as the couple would copy it. */
export async function rsvpLink(request: APIRequestContext, guestId: number): Promise<string> {
  const response = await request.post(`/api/v1/guests/${guestId}/rsvp-link`);
  expect(response.ok(), await response.text()).toBeTruthy();
  return `/rsvp/${((await response.json()) as { token: string }).token}`;
}

/** Fails when the page is wider than the screen (the iPhone layout bugs). */
export async function expectNoHorizontalScroll(page: Page) {
  // clientWidth is the screen's width; on a phone, innerWidth grows with the page.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "the page scrolls sideways").toBeLessThanOrEqual(1);
}

/**
 * The Romanian text the app shows for an English message, so tests read in
 * English but check what guests see (Romanian is the default language).
 */
export function ro(english: string, vars: Record<string, string | number> = {}): string {
  const text = romanian[english] ?? english;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

/**
 * Shows the tables on the seating page: on a phone they have their own tab.
 * Waits for the page to load first (a tap before it is ready is lost, so retry).
 */
export async function showTables(page: Page) {
  const tab = page.getByRole("tab", { name: new RegExp(`^${ro("Tables")}`) });
  // Loaded: the list of guests without a table shows (the tabs only on a phone).
  await expect(page.getByRole("complementary", { name: ro("Guests without a table") })).toBeAttached();
  if (!(await tab.isVisible())) return;
  await expect(async () => {
    await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", "true", { timeout: 1000 });
  }).toPass();
}

/**
 * Clicks something that downloads a file and checks the file: its name, and
 * that it is a real PDF or a CSV with a header row.
 */
export async function expectDownload(page: Page, click: () => Promise<unknown>, kind: "pdf" | "csv") {
  const [download] = await Promise.all([page.waitForEvent("download"), click()]);
  expect(download.suggestedFilename()).toMatch(kind === "pdf" ? /\.pdf$/ : /\.csv$/);
  const file = await download.path();
  const bytes = fs.readFileSync(file);
  if (kind === "pdf") expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
  else expect(bytes.toString("utf8").replace(/^\uFEFF/, "").split("\r\n")[0].length).toBeGreaterThan(0);
  return bytes;
}


/** Picks an action from the ⋯ menu of a wedding's card or an account's row. */
export async function pickAction(item: Locator, name: string, action: string) {
  await item.getByRole("button", { name: ro("More for {name}", { name }) }).click();
  await item.getByRole("button", { name: action, exact: true }).click();
}

/** The main menu: always there on desktop, behind a button on a phone. */
export async function openMenu(page: Page) {
  const menu = page.getByRole("complementary", { name: ro("Main navigation") });
  const button = page.getByRole("button", { name: ro("Open menu") });
  if (await button.isVisible()) {
    const weddings = menu.getByRole("link", { name: ro("Weddings") });
    await expect(async () => {
      if (!(await weddings.isVisible())) await button.click();
      await expect(weddings).toBeVisible({ timeout: 1000 });
    }).toPass();
  }
  return menu;
}
