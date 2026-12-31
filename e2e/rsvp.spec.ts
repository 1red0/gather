import { expect, test } from "@playwright/test";

import { deviceOf, addGuest, expectNoHorizontalScroll, ro, rsvpLink, uniqueName } from "./helpers";

/**
 * A guest opens their private link (signed out, like on their own phone),
 * answers, and the couple sees the answer on the guest list.
 */
test("a guest says yes with a message, and the couple sees it", async ({ page, request, browser }, testInfo) => {
  const name = uniqueName(testInfo, "Radu");
  const guest = await addGuest(request, name);
  const link = await rsvpLink(request, guest.id);

  const guestContext = await browser.newContext({
    ...deviceOf(testInfo),
    storageState: { cookies: [], origins: [] },
  });
  const guestPage = await guestContext.newPage();
  await guestPage.goto(link);
  await expect(guestPage.getByRole("heading", { level: 1 })).toContainText(name);
  await expectNoHorizontalScroll(guestPage);

  const send = guestPage.getByRole("button", { name: ro("Send my answer") });
  // Sent too early, it goes to what is missing and says so.
  await send.click();
  await expect(guestPage.getByLabel(ro("Yes, I'll be there"))).toBeFocused();
  await expect(guestPage.getByText(ro("We still need your answer here."))).toBeVisible();
  // The message box is there from the start, before any answer.
  await expect(guestPage.getByRole("textbox", { name: ro("A message for the couple (optional)") })).toBeVisible();
  await guestPage.getByLabel(ro("Yes, I'll be there")).check();
  await guestPage.getByRole("radiogroup", { name }).getByLabel(ro("Vegetarian")).check();
  await send.click();
  await expect(guestPage.getByLabel(ro("Yes, I'm bringing someone"))).toBeFocused();
  await guestPage.getByLabel(ro("No, I'm coming alone")).check();
  await guestPage
    .getByRole("group", { name: ro("Are you bringing children?") })
    .getByLabel(ro("No"))
    .check();
  await guestPage.getByRole("textbox", { name: ro("Allergies or diet (optional)") }).fill("Fără nuci");
  await guestPage.getByRole("textbox", { name: ro("A message for the couple (optional)") }).fill("Abia așteptăm!");
  await expectNoHorizontalScroll(guestPage);
  await send.click();

  await expect(guestPage.getByRole("heading", { name: ro("Thank you, {names}!", { names: name }) })).toBeVisible();
  await expect(guestPage.getByText("Abia așteptăm!")).toBeVisible();
  await expect(guestPage.getByText("Fără nuci")).toBeVisible();
  await guestContext.close();

  const response = await request.get(`/api/v1/guests/${guest.id}`);
  expect(await response.json()).toMatchObject({
    rsvp_status: "yes",
    menu_type: "vegetarian",
    rsvp_message: "Abia așteptăm!",
    diet: "Fără nuci",
  });

  await page.goto("/dashboard");
  const answer = page.getByRole("listitem").filter({ hasText: name });
  await expect(answer).toContainText("Abia așteptăm!");
  await expect(answer).toContainText("Fără nuci");

  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  await expect(page.getByText("Fără nuci").first()).toBeVisible();
  await expect(page.getByRole("combobox", { name: ro("RSVP for {name}", { name }) })).toHaveValue("yes");
});

test("a guest who comes can put the day in their calendar and call with questions", async ({
  page,
  request,
  browser,
}, testInfo) => {
  await page.goto("/invitation");
  const phone = page.getByLabel(ro("Phone (optional)"));
  await phone.fill("0722 000 111");
  await page.getByRole("button", { name: ro("Save the phone") }).click();
  await expect(page.getByText(ro("Phone saved."))).toBeVisible();

  const guest = await addGuest(request, uniqueName(testInfo, "Sorina"));
  await request.patch(`/api/v1/guests/${guest.id}/rsvp`, { data: { status: "yes" } });
  const guestContext = await browser.newContext({
    ...deviceOf(testInfo),
    storageState: { cookies: [], origins: [] },
  });
  const guestPage = await guestContext.newPage();
  await guestPage.goto(await rsvpLink(request, guest.id));
  const add = guestPage.getByRole("link", { name: ro("Add to calendar: {place}", { place: ro("Party") }) });
  const file = await guestContext.request.get((await add.getAttribute("href")) ?? "");
  expect(file.headers()["content-type"]).toContain("text/calendar");
  expect(await file.text()).toContain("BEGIN:VEVENT");
  await expect(guestPage.getByRole("link", { name: "0722 000 111" })).toHaveAttribute("href", "tel:0722000111");
  await expectNoHorizontalScroll(guestPage);
  await guestContext.close();
});

test("a guest says no", async ({ request, browser }, testInfo) => {
  const name = uniqueName(testInfo, "Dana");
  const guest = await addGuest(request, name);
  const link = await rsvpLink(request, guest.id);

  const guestContext = await browser.newContext({
    ...deviceOf(testInfo),
    storageState: { cookies: [], origins: [] },
  });
  const guestPage = await guestContext.newPage();
  await guestPage.goto(link);
  await guestPage.getByLabel(ro("Sorry, I can't make it")).check();
  await guestPage.getByRole("button", { name: ro("Send my answer") }).click();

  await expect(guestPage.getByText(ro("We'll miss you. Thank you for letting us know."))).toBeVisible();
  await guestContext.close();
  expect(await (await request.get(`/api/v1/guests/${guest.id}`)).json()).toMatchObject({ rsvp_status: "no" });
});

test("a wrong link shows no invitation", async ({ browser }, testInfo) => {
  const context = await browser.newContext({ ...deviceOf(testInfo), storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto("/rsvp/not-a-real-token");
  await expect(page.getByText(ro("This link doesn't open"))).toBeVisible();
  await expect(page.getByRole("button", { name: ro("Send my answer") })).toHaveCount(0);
  // Cut right before its code, it says the same.
  await page.goto("/rsvp/");
  await expect(page.getByText(ro("This link doesn't open"))).toBeVisible();
  // One that can't be reached can be tried again.
  await page.route("**/api/rsvp/*", (route) => route.abort());
  await page.goto("/rsvp/another-made-up-token");
  await expect(page.getByText(ro("The invitation couldn't be opened"))).toBeVisible();
  await page.unroute("**/api/rsvp/*");
  await page.getByRole("button", { name: ro("Try once more") }).click();
  await expect(page.getByText(ro("This link doesn't open"))).toBeVisible();
  await context.close();
});

test("a guest invited to the church brings a plus-one and two children, then changes the answer", async ({
  request,
  browser,
}, testInfo) => {
  const name = uniqueName(testInfo, "Carmen");
  const plusOne = uniqueName(testInfo, "Paul");
  const guest = await addGuest(request, name, { attends_church: true });
  const link = await rsvpLink(request, guest.id);

  const guestContext = await browser.newContext({
    ...deviceOf(testInfo),
    storageState: { cookies: [], origins: [] },
  });
  const page = await guestContext.newPage();
  await page.goto(link);

  // One tap would do for a no; after a yes there is an answer for each place.
  await page.getByLabel(ro("Yes, I'll be there"), { exact: true }).check();
  await page
    .getByRole("group", { name: ro("Religious ceremony") })
    .getByLabel(ro("I'll be there"))
    .check();
  // The message box shows before the party is answered too.
  await expect(page.getByRole("textbox", { name: ro("A message for the couple (optional)") })).toBeVisible();
  await page
    .getByRole("group", { name: ro("Party") })
    .getByLabel(ro("I'll be there"))
    .check();

  const plusOneGroup = page.getByRole("group", { name: ro("Are you bringing a plus-one?") });
  await plusOneGroup.getByLabel(ro("Yes, I'm bringing someone")).check();
  await page.getByLabel(ro("Their name")).fill(plusOne);
  await page
    .getByRole("radiogroup", { name: ro("Their menu") })
    .getByLabel(ro("Vegetarian"))
    .check();

  await page
    .getByRole("group", { name: ro("Are you bringing children?") })
    .getByLabel(ro("Yes"))
    .check();
  await page.getByRole("button", { name: ro("One child more") }).click();
  await page
    .getByRole("radiogroup", { name: ro("Child {n}", { n: 2 }) })
    .getByLabel(ro("Children's vegetarian menu"))
    .check();
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: ro("Send my answer") }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(name);

  const saved = (await (await request.get(`/api/v1/guests/${guest.id}`)).json()) as { partner_id: number };
  expect(saved).toMatchObject({
    rsvp_status: "yes",
    attends_church: true,
    children_count: 2,
    children_menus: ["child", "vegetarian"],
  });
  const partner = (await (await request.get(`/api/v1/guests/${saved.partner_id}`)).json()) as Record<string, unknown>;
  expect(partner).toMatchObject({ name: plusOne, menu_type: "vegetarian", attends_church: true });

  // Changing the answer: no longer coming to the party.
  await page.getByRole("button", { name: ro("Change my answer") }).click();
  await page
    .getByRole("group", { name: ro("Party") })
    .getByLabel(ro("I can't make it"))
    .check();
  await page.getByRole("button", { name: ro("Send my answer") }).click();
  await expect(page.getByRole("button", { name: ro("Change my answer") })).toBeVisible();
  await expect
    .poll(
      async () =>
        ((await (await request.get(`/api/v1/guests/${guest.id}`)).json()) as { rsvp_status: string }).rsvp_status,
    )
    .toBe("no");
  await guestContext.close();
});

test("on a two-person invitation the plus-one comes without the guest and brings someone else, then both come", async ({
  request,
  browser,
}, testInfo) => {
  const name = uniqueName(testInfo, "Ana");
  const partner = uniqueName(testInfo, "Mihai");
  const other = uniqueName(testInfo, "Ioana");
  const guest = (await addGuest(request, name, {
    plus_one: true,
    partner: { name: partner, menu_type: "standard" },
  })) as unknown as {
    id: number;
    partner_id: number;
  };
  const link = await rsvpLink(request, guest.id);

  const guestContext = await browser.newContext({
    ...deviceOf(testInfo),
    storageState: { cookies: [], origins: [] },
  });
  const page = await guestContext.newPage();
  await page.goto(link);
  await page.getByLabel(ro("Yes, we'll be there")).check();

  // Both are ticked at first; with two coming there is no plus-one to name.
  const who = page.getByRole("group", { name: ro("Who is coming?") });
  await expect(who.getByLabel(name)).toBeChecked();
  await expect(who.getByLabel(partner)).toBeChecked();
  await expect(page.getByLabel(ro("Their name"))).toHaveCount(0);

  // Nobody ticked: they must tick someone or say no.
  await who.getByLabel(name).uncheck();
  await who.getByLabel(partner).uncheck();
  await expect(page.getByText(ro("Tick at least one of you, or answer above that you can't make it."))).toBeVisible();

  // Only the plus-one comes, with someone else.
  await who.getByLabel(partner).check();
  await expect(page.getByRole("radiogroup", { name })).toHaveCount(0);
  const plusOneGroup = page.getByRole("group", { name: ro("Is {name} bringing someone else?", { name: partner }) });
  await plusOneGroup.getByLabel(ro("Yes, with someone else")).check();
  await page.getByLabel(ro("Their name")).fill(other);
  await page
    .getByRole("radiogroup", { name: ro("Their menu") })
    .getByLabel(ro("Vegetarian"))
    .check();
  await page
    .getByRole("group", { name: ro("Are you bringing children?") })
    .getByLabel(ro("No"))
    .check();
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: ro("Send my answer") }).click();

  const answer = page.locator(".rsvp-answer");
  await expect(answer.getByText(other)).toBeVisible();
  await expect(answer.getByText(`${name} · ${ro("Can't make it")}`)).toBeVisible();
  const status = async (id: number) =>
    ((await (await request.get(`/api/v1/guests/${id}`)).json()) as { rsvp_status: string }).rsvp_status;
  expect(await status(guest.id)).toBe("no");
  expect(await status(guest.partner_id)).toBe("yes");

  // Reopened later, the answer is as given; then the guest comes after all, with no one else.
  await page.reload();
  await expect(answer.getByText(other)).toBeVisible();
  await page.getByRole("button", { name: ro("Change my answer") }).click();
  await expect(who.getByLabel(name)).not.toBeChecked();
  await expect(who.getByLabel(partner)).toBeChecked();
  await who.getByLabel(name).check();
  await expect(page.getByLabel(ro("Their name"))).toHaveCount(0);
  await page.getByRole("button", { name: ro("Send my answer") }).click();
  await expect(page.getByRole("button", { name: ro("Change my answer") })).toBeVisible();
  await expect(answer.getByText(other)).toHaveCount(0);
  expect(await status(guest.id)).toBe("yes");
  expect(await status(guest.partner_id)).toBe("yes");
  await guestContext.close();
});
