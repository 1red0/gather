/** What can go wrong while a guest answers: another language, Back, second thoughts, someone else with the same link. */
import { type Browser, expect, type Page, test, type TestInfo } from "@playwright/test";

import { addGuest, deviceOf, expectNoHorizontalScroll, ro, rsvpLink, uniqueName } from "./helpers";

const YES = ro("Yes, I'll be there");
const NO = ro("Sorry, I can't make it");
const message = (page: Page) => page.getByRole("textbox", { name: ro("A message for the couple (optional)") });
const send = (page: Page) => page.getByRole("button", { name: ro("Send my answer") });

const guestPage = async (browser: Browser, testInfo: TestInfo) =>
  (await browser.newContext({ ...deviceOf(testInfo), storageState: { cookies: [], origins: [] } })).newPage();

/** Says yes, alone and without children. */
async function sayYes(page: Page) {
  await page.getByLabel(YES, { exact: true }).check();
  await page.getByLabel(ro("No, I'm coming alone")).check();
  await page
    .getByRole("group", { name: ro("Are you bringing children?") })
    .getByLabel(ro("No"))
    .check();
}

/** Shows this page's link with an invitation: the wedding is shared with other tests, so its own isn't changed. */
const withInvitation = (page: Page, design: string) =>
  page.route("**/api/rsvp/*", async (route) => {
    const response = await route.fetch();
    const card = { design, names: "Ana & Mihai", message: null };
    await route.fulfill({ response, json: { ...(await response.json()), card, couple: card.names } });
  });

test("the second of two people on one link sees the first one's answer before replacing it", async ({
  request,
  browser,
}, testInfo) => {
  const guest = await addGuest(request, uniqueName(testInfo, "Radu"));
  const link = await rsvpLink(request, guest.id);
  const [first, second] = [await guestPage(browser, testInfo), await guestPage(browser, testInfo)];
  await first.goto(link);
  await second.goto(link);
  await second.getByLabel(NO).check();

  await sayYes(first);
  await message(first).fill("Abia așteptăm!");
  await send(first).click();
  await expect(first.getByRole("button", { name: ro("Change my answer") })).toBeVisible();

  await send(second).click();
  await expect(second.getByRole("heading", { name: ro("Someone has already answered") })).toBeFocused();
  await expect(second.getByText("Abia așteptăm!")).toBeVisible();
  const status = async () =>
    ((await (await request.get(`/api/v1/guests/${guest.id}`)).json()) as { rsvp_status: string }).rsvp_status;
  expect(await status()).toBe("yes");
  await second.getByRole("button", { name: ro("Replace it with mine") }).click();
  await expect(second.getByText(ro("We'll miss you. Thank you for letting us know."))).toBeVisible();
  expect(await status()).toBe("no");
  await first.context().close();
  await second.context().close();
});

test("changing the language keeps what was filled in", async ({ request, browser }, testInfo) => {
  const guest = await addGuest(request, uniqueName(testInfo, "Dana"));
  const page = await guestPage(browser, testInfo);
  await page.goto(await rsvpLink(request, guest.id));
  await page.getByLabel(YES, { exact: true }).check();
  await message(page).fill("Fără gluten");
  await page.getByRole("button", { name: "EN" }).click();
  await expect(page.getByLabel("Yes, I'll be there")).toBeChecked();
  await expect(page.getByRole("textbox", { name: "A message for the couple (optional)" })).toHaveValue("Fără gluten");
  await page.context().close();
});

test("the thanks are focused and fit a small phone with three children", async ({ request, browser }, testInfo) => {
  const name = uniqueName(testInfo, "Bianca");
  const guest = await addGuest(request, name);
  const page = await guestPage(browser, testInfo);
  await page.setViewportSize({ width: 320, height: 568 });
  await withInvitation(page, "cats-heart");
  await page.goto(await rsvpLink(request, guest.id));
  await page.getByRole("button", { name: ro("Answer the invitation") }).click();
  await sayYes(page);
  await page
    .getByRole("group", { name: ro("Are you bringing children?") })
    .getByLabel(ro("Yes"))
    .check();
  const more = page.getByRole("button", { name: ro("One child more") });
  await more.click();
  await more.click();
  await expectNoHorizontalScroll(page);
  await send(page).click();
  await expect(page.getByRole("heading", { name: ro("Thank you, {names}!", { names: name }) })).toBeFocused();
  await expect(page.getByText(`3 × ${ro("children's standard menu")}`)).toBeVisible();
  await expect(page.getByText("Ana & Mihai")).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.context().close();
});

test("changing an answer starts at the top, from the answer the couple has", async ({ request, browser }, testInfo) => {
  const guest = await addGuest(request, uniqueName(testInfo, "Vlad"));
  const page = await guestPage(browser, testInfo);
  await page.goto(await rsvpLink(request, guest.id));
  await sayYes(page);
  await send(page).click();

  const change = page.getByRole("button", { name: ro("Change my answer") });
  await change.click();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.getByLabel(NO).check();
  await message(page).fill("Nu mai putem");
  await page.getByRole("button", { name: ro("Keep my answer") }).click();
  await change.click();
  await expect(page.getByLabel(YES, { exact: true })).toBeChecked();
  await expect(message(page)).toHaveValue("");
  await page.context().close();
});

test("Back goes from the form to the invitation, and the answers wait there", async ({
  request,
  browser,
}, testInfo) => {
  const guest = await addGuest(request, uniqueName(testInfo, "Ioana"));
  const page = await guestPage(browser, testInfo);
  await withInvitation(page, "flower-heart");
  await page.goto(await rsvpLink(request, guest.id));
  const goOn = page.getByRole("button", { name: ro("Answer the invitation") });
  await goOn.click();
  await page.getByLabel(YES, { exact: true }).check();
  await message(page).fill("Venim!");
  await page.goBack();
  await goOn.click();
  await expect(page.getByLabel(YES, { exact: true })).toBeChecked();
  await expect(message(page)).toHaveValue("Venim!");
  await page.context().close();
});

test("a guest is told that the date changed", async ({ request, browser }, testInfo) => {
  const guest = await addGuest(request, uniqueName(testInfo, "Sorin"));
  const link = await rsvpLink(request, guest.id);
  const page = await guestPage(browser, testInfo);
  // The wedding is shared with other tests, so its own date isn't changed.
  await page.route("**/api/rsvp/*", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), previous_date: "2027-01-02" } });
  });
  await page.goto(link);
  await expect(page.getByText(ro("The date has changed."))).toBeVisible();
  await expect(page.getByText(/nu sâmbătă, 2 ianuarie 2027/)).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.context().close();
});
