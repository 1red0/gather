import { expect, test } from "@playwright/test";

import { addGuest, ro, rsvpLink, uniqueName } from "./helpers";

// The wedding is shared with the other tests' RSVP links: this one shows each guest link an invitation of its own by answering for the server.
const CARD = { design: "envelope", names: "Ana & Mihai", message: "Vă așteptăm cu drag!" };

test("the couple previews an invitation for one guest and for two, then picks it", async ({ page }) => {
  let saved: Record<string, unknown> = { design: null, names: null, message: null };
  await page.route("**/api/v1/invitation", async (route) => {
    if (route.request().method() === "PUT") saved = route.request().postDataJSON();
    await route.fulfill({ json: { ...saved, suggested_names: null, event_date: "2027-09-11", change_id: null } });
  });
  await page.goto("/invitation");
  await page.getByLabel(ro("Your names")).fill(CARD.names);
  await page.getByLabel(ro("A few words for your guests (optional)")).fill(CARD.message);
  const design = page.getByRole("button", { name: ro("Heart wreath") });
  await design.click();
  const preview = page.getByRole("dialog", { name: ro("Heart wreath") });
  await expect(preview.getByRole("heading", { level: 1 })).toHaveText(/^Dragă\s+Maria Popescu$/);
  await expect(preview.getByText(CARD.message)).toBeVisible();
  await preview.getByRole("radio", { name: ro("Two guests") }).click();
  await expect(preview.getByRole("heading", { level: 1 })).toHaveText(/^Dragi\s+Maria Popescu\s*& Mihai Popescu$/);
  await preview.getByRole("button", { name: ro("See the form") }).click();
  await expect(preview.getByRole("button", { name: ro("Send my answer") })).toBeVisible();
  await preview.getByRole("button", { name: ro("Use this invitation") }).click();
  await expect(preview).toBeHidden();
  await expect(design).toHaveAttribute("aria-pressed", "true");
  expect(saved).toEqual({ ...CARD, design: "wreath" });
});

test("a guest opens the envelope, reads the invitation and goes on to answer", async ({ page, request }, testInfo) => {
  const guest = await addGuest(request, uniqueName(testInfo, "Dana"));
  const link = await rsvpLink(request, guest.id);
  await page.route("**/api/rsvp/*", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), card: CARD } });
  });
  await page.goto(link);
  await page
    .getByRole("button", { name: ro("Invitation for {names}. Tap to open it.", { names: guest.name }) })
    .click();
  await expect(page.getByText(CARD.message)).toBeVisible();
  const answer = page.getByRole("button", { name: ro("Answer the invitation") });
  await answer.click();
  await expect(page.getByRole("button", { name: ro("Send my answer") })).toBeVisible();

  await page.getByRole("button", { name: ro("See the invitation again") }).click();
  await expect(page.getByRole("button", { name: ro("Send my answer") })).toBeHidden();
});

test("a guest whose answer the couple noted still gets the invitation first", async ({ page, request }, testInfo) => {
  const guest = await addGuest(request, uniqueName(testInfo, "Elena"));
  await request.patch(`/api/v1/guests/${guest.id}/rsvp`, { data: { status: "yes" } });
  await page.route("**/api/rsvp/*", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), card: { ...CARD, design: "wreath" } } });
  });
  await page.goto(await rsvpLink(request, guest.id));
  await page.getByRole("button", { name: ro("See your answer") }).click();
  await expect(page.getByText(ro("We noted that you are coming."))).toBeVisible();
  await expect(page.getByRole("button", { name: ro("Change my answer") })).toBeVisible();
  await page.getByRole("button", { name: ro("See the invitation again") }).click();
  await expect(page.getByRole("button", { name: ro("See your answer") })).toBeVisible();
});

test("the plants of an invitation stay clear of its words on a small phone", async ({ page, request }, testInfo) => {
  const guest = await addGuest(request, uniqueName(testInfo, "Dana"));
  const link = await rsvpLink(request, guest.id);
  const message =
    "Ne-am bucura din toată inima să ne fiți alături în ziua nunții noastre, la biserică și la petrecerea de după.";
  await page.route("**/api/rsvp/*", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), card: { ...CARD, design: "cats-vine", message } },
    });
  });
  await page.setViewportSize({ width: 320, height: 480 });
  await page.goto(link);
  await expect(page.getByText(message)).toBeVisible();
  // A tap shows it finished, every leaf in its place.
  await page.getByText(message).click();
  const touching = await page.getByText(message).evaluate((words) => {
    const text = words.getBoundingClientRect();
    return [...document.querySelectorAll(".inv-vines img")].filter((plant) => {
      const box = plant.getBoundingClientRect();
      return box.left < text.right && box.right > text.left && box.top < text.bottom && box.bottom > text.top;
    }).length;
  });
  expect(touching).toBe(0);
});

test("the answer button shows as soon as the keyboard reaches it", async ({ page, request }, testInfo) => {
  const guest = await addGuest(request, uniqueName(testInfo, "Dana"));
  const link = await rsvpLink(request, guest.id);
  await page.route("**/api/rsvp/*", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), card: { ...CARD, design: "wreath" } } });
  });
  await page.goto(link);
  const answer = page.getByRole("button", { name: ro("Answer the invitation") });
  await answer.focus();
  // Its own turn comes only after some seconds.
  await expect(answer).toHaveCSS("opacity", "1", { timeout: 1000 });
});
