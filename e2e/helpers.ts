import fs from "node:fs";

import { unzipSync } from "fflate";

import {
  type APIRequestContext,
  type Browser,
  type BrowserContextOptions,
  expect,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test";

import { ro as romanian } from "../src/shared/i18n/ro";
import { itemAt } from "../src/shared/item-at";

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
  const { overflow, outside } = await page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    const edge = (element: Element) => Math.round(element.getBoundingClientRect().right + window.scrollX);
    const named = (element: Element) => `${element.tagName}.${element.getAttribute("class") ?? ""} to ${edge(element)}`;
    return {
      overflow: scrollWidth - clientWidth,
      outside: [...document.querySelectorAll("body *")].filter((element) => edge(element) > clientWidth + 1).map(named),
    };
  });
  expect(overflow, `the page scrolls sideways; past its edge: ${outside.join(", ")}`).toBeLessThanOrEqual(1);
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
 * Opens a dialog. Tapped before the page is ready, its button does nothing yet, so it taps until the dialog shows;
 * never once it does, as the button then lies behind it and can't be tapped again.
 */
export async function openDialog(button: Locator, dialog: Locator) {
  await expect(async () => {
    if (!(await dialog.isVisible())) await button.click({ timeout: 1000 });
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
}

/**
 * Shows the tables on the seating page: on a phone they have their own tab.
 * Waits for the page to load first (a tap before it is ready is lost, so retry).
 */
export async function showTables(page: Page) {
  const tab = page.getByRole("tab", { name: new RegExp(`^${ro("Tables")}`) });
  // Loaded: the list of guests without a table is there (a phone may show another tab).
  await expect(page.locator(".unseated-panel")).toBeAttached();
  if (!(await tab.isVisible())) return;
  await expect(async () => {
    await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", "true", { timeout: 1000 });
  }).toPass();
}

/** Shows the room plan: a tab of its own on a phone, a switch over the tables on a computer. */
export async function showPlan(page: Page) {
  const tab = page.getByRole("tab", { name: ro("Floor plan"), exact: true });
  await expect(page.locator(".unseated-panel")).toBeAttached();
  const button = (await tab.isVisible()) ? tab : page.getByRole("radio", { name: ro("Room plan") });
  const plan = page.getByRole("group", { name: ro("Room plan") });
  await expect(async () => {
    await button.click();
    await expect(plan).toBeVisible({ timeout: 1000 });
  }).toPass();
  return plan;
}

/** A phone has what changes the room behind a button. */
export async function showRoomTools(page: Page) {
  const toggle = page.getByRole("button", { name: ro("Edit the plan") });
  if ((await toggle.isVisible()) && (await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
}

/** The files in the ZIP that a click downloads, by their path. */
export async function expectZip(page: Page, click: () => Promise<unknown>): Promise<Record<string, Uint8Array>> {
  const [download] = await Promise.all([page.waitForEvent("download"), click()]);
  expect(download.suggestedFilename()).toMatch(/^planul-nuntii-.*\.zip$/);
  return unzipSync(new Uint8Array(fs.readFileSync(await download.path())));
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
  else
    expect(
      itemAt(
        bytes
          .toString("utf8")
          .replace(/^\uFEFF/, "")
          .split("\r\n"),
        0,
      ).length,
    ).toBeGreaterThan(0);
  return bytes;
}

/** The password of the accounts tests make for themselves. */
export const OWN_PASSWORD = "a password of my own";

/** The settings of the device a test runs on, for a browser it opens itself. */
export function deviceOf({ project }: TestInfo): BrowserContextOptions {
  const { viewport, userAgent, hasTouch, isMobile, baseURL, deviceScaleFactor, locale, timezoneId } = project.use;
  return Object.fromEntries(
    Object.entries({ viewport, userAgent, hasTouch, isMobile, baseURL, deviceScaleFactor, locale, timezoneId }).filter(
      ([, value]) => value !== undefined,
    ),
  );
}

/** Another person's browser, signed out. With an address of its own: one address may only make a few accounts. */
export async function otherBrowser(browser: Browser, testInfo: TestInfo) {
  const address = `e2e-${testInfo.testId}-${testInfo.project.name}-${testInfo.retry}-${Math.random()}`;
  return browser.newContext({
    ...deviceOf(testInfo),
    storageState: { cookies: [], origins: [] },
    extraHTTPHeaders: { "x-forwarded-for": address },
  });
}

/** An invite link to the wedding that is open for `request`, as its admin would send it. */
export async function inviteLink(request: APIRequestContext, role = "viewer"): Promise<string> {
  const response = await request.post("/api/v1/invites", { data: { role } });
  expect(response.ok(), await response.text()).toBeTruthy();
  return `/invite/${((await response.json()) as { token: string }).token}`;
}

/** Someone with a new account and a browser of their own, who joined, only to look, the wedding open for `request`. */
export async function joinWedding(browser: Browser, testInfo: TestInfo, request: APIRequestContext, username: string) {
  const context = await otherBrowser(browser, testInfo);
  const made = await context.request.post("/api/auth/sign-up", {
    data: { username, email: `${username}@example.com`, password: OWN_PASSWORD },
  });
  expect(made.ok(), await made.text()).toBeTruthy();
  const { id } = (await made.json()) as { id: number };
  const joined = await context.request.post(`/api${await inviteLink(request)}`);
  expect(joined.ok(), await joined.text()).toBeTruthy();
  return { id, username, context };
}

/** Types in the search box of a list, again until the page is ready: what is typed before that is lost. */
export async function searchFor(page: Page, text: string) {
  const box = page.getByRole("searchbox").first();
  await expect(async () => {
    await box.fill("");
    await box.fill(text);
    await expect(page.getByRole("button", { name: ro("Clear search") }).first()).toBeVisible({ timeout: 1000 });
  }).toPass();
}

/** Picks an action from the ⋯ menu of a wedding's card or an account's row. */
export async function pickAction(item: Locator, name: string, action: string) {
  await item.getByRole("button", { name: ro("More for {name}", { name }) }).click();
  await item.getByRole("button", { name: action, exact: true }).click();
}

/** The button of the main menu: in the bar at the bottom of a phone, or in the one on top; none on desktop. */
export const menuButton = (page: Page) => page.locator(".tab-bar button, .menu-button").filter({ visible: true });

/** On a phone a guest's row is two lines, and a tap shows the rest of it; elsewhere it is all there. */
export async function unfold(row: Locator): Promise<Locator> {
  await expect(row).toBeVisible();
  const toggle = row.locator('.row-toggle[aria-expanded="false"]');
  if (await toggle.isVisible()) await toggle.press("Enter");
  return row;
}

/** On a phone the buttons of a page's heading are behind ⋯; elsewhere they are side by side. */
export async function openMore(page: Page) {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const toggle = page.locator('.more-toggle[aria-expanded="false"]');
  if (await toggle.isVisible()) await toggle.click();
}

/** The main menu: always there on desktop, behind a button on a phone. */
export async function openMenu(page: Page) {
  const menu = page.getByRole("complementary", { name: ro("Main navigation") });
  const button = menuButton(page);
  if (await button.isVisible()) {
    const link = menu.getByRole("link").first();
    await expect(async () => {
      if (!(await link.isVisible())) await button.click();
      await expect(link).toBeVisible({ timeout: 1000 });
    }).toPass();
  }
  return menu;
}

/**
 * Waits until a closed popup has taken its step out of the browser's history, which would stop a page that is opening.
 * `left`: how many popups are still open.
 */
export const popupsClosed = (page: Page, left = 0) =>
  page.waitForFunction((most) => ((history.state as { popups?: number } | null)?.popups ?? 0) <= most, left);
