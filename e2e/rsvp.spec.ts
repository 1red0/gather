import { expect, test } from "@playwright/test";

import { addGuest, expectNoHorizontalScroll, ro, rsvpLink, uniqueName } from "./helpers";

/**
 * A guest opens their private link (signed out, like on their own phone),
 * answers, and the couple sees the answer on the guest list.
 */
test("a guest says yes with a message, and the couple sees it", async ({ page, request, browser }, testInfo) => {
  const name = uniqueName(testInfo, "Radu");
  const guest = await addGuest(request, name);
  const link = await rsvpLink(request, guest.id);

  const guestContext = await browser.newContext({ ...testInfo.project.use, storageState: { cookies: [], origins: [] } });
  const guestPage = await guestContext.newPage();
  await guestPage.goto(link);
  await expect(guestPage.getByRole("heading", { level: 1 })).toContainText(name);
  await expectNoHorizontalScroll(guestPage);

  const send = guestPage.getByRole("button", { name: ro("Send my answer") });
  await expect(send).toBeDisabled();
  await guestPage.getByLabel(ro("Yes, I'll be there")).check();
  await guestPage.getByRole("combobox", { name }).selectOption({ label: ro("Vegetarian") });
  await guestPage.getByLabel(ro("No, I'm coming alone")).check();
  await guestPage.getByRole("group", { name: ro("Are you bringing children?") }).getByLabel(ro("No")).check();
  await guestPage.getByRole("textbox").fill("Abia așteptăm!");
  await expectNoHorizontalScroll(guestPage);
  await send.click();

  await expect(guestPage.getByRole("heading", { name: ro("Thank you, {names}!", { names: name }) })).toBeVisible();
  await expect(guestPage.getByText("Abia așteptăm!")).toBeVisible();
  await guestContext.close();

  const response = await request.get(`/api/v1/guests/${guest.id}`);
  expect(await response.json()).toMatchObject({ rsvp_status: "yes", menu_type: "vegetarian", rsvp_message: "Abia așteptăm!" });

  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  await expect(page.getByRole("combobox", { name: ro("RSVP for {name}", { name }) })).toHaveValue("yes");
});

test("a guest says no", async ({ request, browser }, testInfo) => {
  const name = uniqueName(testInfo, "Dana");
  const guest = await addGuest(request, name);
  const link = await rsvpLink(request, guest.id);

  const guestContext = await browser.newContext({ ...testInfo.project.use, storageState: { cookies: [], origins: [] } });
  const guestPage = await guestContext.newPage();
  await guestPage.goto(link);
  await guestPage.getByLabel(ro("Sorry, I can't make it")).check();
  await guestPage.getByRole("button", { name: ro("Send my answer") }).click();

  await expect(guestPage.getByText(ro("We'll miss you. Thank you for letting us know."))).toBeVisible();
  await guestContext.close();
  expect(await (await request.get(`/api/v1/guests/${guest.id}`)).json()).toMatchObject({ rsvp_status: "no" });
});

test("a wrong link shows no invitation", async ({ browser }, testInfo) => {
  const context = await browser.newContext({ ...testInfo.project.use, storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto("/rsvp/not-a-real-token");
  await expect(page.getByText(ro("This RSVP link is not valid. Please ask the couple for a new one."))).toBeVisible();
  await expect(page.getByRole("button", { name: ro("Send my answer") })).toHaveCount(0);
  await context.close();
});
