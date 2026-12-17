import { expect, type APIRequestContext, type Page, type TestInfo } from "@playwright/test";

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
