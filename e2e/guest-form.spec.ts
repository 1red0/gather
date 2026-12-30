/** Adding and changing a guest through the form, and what it refuses. */
import { expect, test, type Page } from "@playwright/test";
import { addGuest, expectNoHorizontalScroll, openDialog, ro, uniqueName } from "./helpers";
import { MOCK_COUPLE } from "./mock-data";
import { REFUSALS } from "../src/shared/domain/refusals";

/** Opens the form of the guest with this name, from the list. */
async function openGuest(page: Page, name: string) {
  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  const dialog = page.getByRole("dialog", { name: ro("Edit guest") });
  const row = page.getByRole("row").filter({ hasText: name }).first();
  await openDialog(row.getByRole("button", { name: ro("Edit") }), dialog);
  return dialog;
}

const tooMany = (total: number) => ro(REFUSALS.tooManyChildren, { total, most: 10 });

test("the couple adds a guest and sets their answer", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Andreea");
  await page.goto("/guests");
  await page.getByRole("button", { name: ro("Add guest") }).click();

  const dialog = page.getByRole("dialog", { name: ro("Add guest") });
  await dialog.getByLabel(ro("Full name")).fill(name);
  await dialog.getByLabel(ro("Guest type")).selectOption({ label: ro("Friend") });
  await dialog.getByLabel(ro("Side")).selectOption({ label: ro("Groom's side") });
  await dialog
    .getByRole("radiogroup", { name: ro("Menu") })
    .getByLabel(ro("Standard"))
    .check();
  await expectNoHorizontalScroll(page);
  await dialog.getByRole("button", { name: ro("Save details"), exact: true }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("searchbox").fill(name);
  const answer = page.getByRole("combobox", { name: ro("RSVP for {name}", { name }) });
  await expect(answer).toHaveValue("pending");
  await answer.selectOption("yes");

  // Saved on the server, not only on screen.
  await expect
    .poll(async () => {
      const guests = (await (await request.get("/api/v1/guests?limit=1000")).json()) as Array<{
        name: string;
        rsvp_status: string;
      }>;
      return guests.find((guest) => guest.name === name)?.rsvp_status;
    })
    .toBe("yes");
});

test("a field that gets locked is no longer marked as missing", async ({ page }) => {
  await page.goto("/guests");
  await page.getByRole("button", { name: ro("Add guest") }).click();
  const dialog = page.getByRole("dialog", { name: ro("Add guest") });
  const save = dialog.getByRole("button", { name: ro("Save details"), exact: true });
  const side = dialog.getByLabel(ro("Side"));
  const marked = (label: string) => dialog.locator(".is-invalid").filter({ hasText: ro(label) });

  await save.click();
  await expect(marked("Side")).toHaveCount(1);
  await expect(side).toHaveAttribute("aria-invalid", "true");

  // Godparents still have to be on a side; the bride and groom have none, so theirs is locked.
  await dialog.getByLabel(ro("Guest type")).selectOption("godparent");
  await expect(side).toBeEnabled();
  await expect(marked("Side")).toHaveCount(1);
  await dialog.getByLabel(ro("Guest type")).selectOption("bride");
  await expect(side).toBeDisabled();
  await expect(marked("Side")).toHaveCount(0);
  await expect(side).not.toHaveAttribute("aria-invalid");

  // Saving again marks only what is still missing (the names of both the bride and the groom).
  await save.click();
  await expect(marked("Full name")).toHaveCount(1);
  await expect(marked("Groom's name")).toHaveCount(1);
  await expect(marked("Side")).toHaveCount(0);
});

test("only the required field of a payment is marked, not its note", async ({ page }) => {
  await page.goto("/attires");
  await page.getByRole("button", { name: ro("Add attire item") }).click();
  const dialog = page.getByRole("dialog", { name: ro("Add attire item") });
  // Payments can only be added once there is a price.
  await dialog.locator('input[name="price"]').fill("500");
  await dialog.getByRole("button", { name: ro("Add payment") }).click();
  await dialog.getByRole("button", { name: ro("Save details"), exact: true }).click();

  const amount = dialog.getByLabel(ro("Payment {n}: amount", { n: 1 }));
  const note = dialog.getByLabel(ro("Payment {n}: note", { n: 1 }));
  await expect(amount).toHaveAttribute("aria-invalid", "true");
  await expect(amount).not.toHaveCSS("box-shadow", "none");
  await expect(note).toHaveCSS("box-shadow", "none");

  // Writing the optional note doesn't take the mark off the amount.
  await note.fill("Avans");
  await note.blur();
  await expect(note).toHaveCSS("box-shadow", "none");
  await expect(amount).not.toHaveCSS("box-shadow", "none");
  await amount.fill("100");
  await amount.blur();
  await expect(amount).toHaveCSS("box-shadow", "none");
});

test("the couple adds a guest with a plus-one through the form", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Victor");
  const partner = uniqueName(testInfo, "Irina");
  await page.goto("/guests");
  await page.getByRole("button", { name: ro("Add guest") }).click();
  const dialog = page.getByRole("dialog", { name: ro("Add guest") });
  await dialog.getByLabel(ro("Full name")).first().fill(name);
  await dialog.getByLabel(ro("Guest type")).selectOption("family");
  await dialog.getByLabel(ro("Side")).selectOption("bride");
  await dialog
    .getByRole("radiogroup", { name: ro("Menu") })
    .first()
    .getByLabel(ro("Standard"))
    .check();
  await dialog.getByLabel(ro("Comes to the church")).check();
  await dialog.getByLabel(ro("Bringing a plus-one")).check();
  const plusOne = dialog.locator(".partner-details");
  await plusOne.getByLabel(ro("Full name")).fill(partner);
  await plusOne
    .getByRole("radiogroup", { name: ro("Menu") })
    .getByLabel(ro("Vegetarian"))
    .check();
  await dialog.getByRole("button", { name: ro("Save details"), exact: true }).click();
  await expect(dialog).toBeHidden();

  const guests = (await (await request.get("/api/v1/guests?limit=1000")).json()) as Array<Record<string, unknown>>;
  const guest = guests.find((g) => g.name === name)!;
  expect(guest).toMatchObject({ guest_type: "family", attends_church: true, plus_one: true });
  // The plus-one follows the guest to the church.
  expect(guests.find((g) => g.id === guest.partner_id)).toMatchObject({
    name: partner,
    menu_type: "vegetarian",
    attends_church: true,
  });
});

for (const { type, other } of [
  { type: "bride", other: "Groom" },
  { type: "groom", other: "Bride" },
]) {
  test(`adding a ${type} asks for the ${other.toLowerCase()} too`, async ({ page }) => {
    // The mock wedding has its couple already, so the server's answer is made up here.
    const sent: unknown[] = [];
    await page.route("**/api/v1/guests", (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      sent.push(route.request().postDataJSON());
      return route.fulfill({ json: { id: 1 } });
    });
    await page.goto("/guests");
    const dialog = page.getByRole("dialog", { name: ro("Add guest") });
    await openDialog(page.getByRole("button", { name: ro("Add guest") }), dialog);
    await dialog.getByLabel(ro("Full name")).fill("Prima Test");
    // They give no gift: the field goes away, and an amount already typed isn't sent.
    const gift = dialog.getByLabel(ro("Gift received (RON)"));
    await gift.fill("100");
    await dialog.getByLabel(ro("Guest type")).selectOption(type);
    await expect(gift).toHaveCount(0);
    await dialog
      .getByRole("radiogroup", { name: ro("Menu") })
      .first()
      .getByLabel(ro("Standard"))
      .check();

    const partner = dialog.locator(".partner-details");
    await expect(partner.getByRole("heading", { name: ro(other), exact: true })).toBeVisible();
    const name = partner.getByLabel(ro(`${other}'s name`));
    await dialog.getByRole("button", { name: ro("Save details"), exact: true }).click();
    await expect(dialog.getByRole("alert")).toHaveText(ro("Check the fields marked in red."));
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expectNoHorizontalScroll(page);
    expect(sent).toEqual([]);

    await name.fill("A Doua Test");
    await partner
      .getByRole("radiogroup", { name: ro("Menu") })
      .getByLabel(ro("Vegetarian"))
      .check();
    await dialog.getByRole("button", { name: ro("Save details"), exact: true }).click();
    await expect(dialog).toBeHidden();
    expect(sent).toMatchObject([
      {
        name: "Prima Test",
        guest_type: type,
        guest_side: "none",
        plus_one: true,
        partner: { name: "A Doua Test", menu_type: "vegetarian" },
      },
    ]);
    expect(sent[0]).not.toHaveProperty("gift_amount");
  });
}

test("the bride's details have no gift, a guest's do", async ({ page }) => {
  await page.goto("/guests");
  const dialog = page.getByRole("dialog", { name: ro("Edit guest") });
  for (const { name, gifts } of [
    { name: MOCK_COUPLE.bride, gifts: 0 },
    { name: "Mihai Exemplu", gifts: 1 },
  ]) {
    await page.getByRole("searchbox").fill(name);
    await openDialog(
      page
        .getByRole("row")
        .filter({ hasText: name })
        .first()
        .getByRole("button", { name: ro("Edit") }),
      dialog,
    );
    await expect(dialog.getByLabel(ro("Phone")).first()).toBeVisible();
    await expect(dialog.getByLabel(ro("Gift received (RON)"))).toHaveCount(gifts);
    await dialog.getByRole("button", { name: ro("Cancel") }).click();
    await expect(dialog).toBeHidden();
  }
});

test("a guest on the list can't be made a bride or groom alone", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Sorin");
  await addGuest(request, name);
  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  const dialog = page.getByRole("dialog");
  await openDialog(
    page
      .getByRole("row")
      .filter({ hasText: name })
      .getByRole("button", { name: ro("Edit") }),
    dialog,
  );
  const type = dialog.getByLabel(ro("Guest type"));
  await expect(type.locator("option:enabled")).toHaveText([ro("Family"), ro("Friend"), ro("Godparent")]);
});

test("two guests with 10 children each are linked only once they bring 10 together", async ({
  page,
  request,
}, testInfo) => {
  const name = uniqueName(testInfo, "Ana");
  const other = uniqueName(testInfo, "Radu");
  await addGuest(request, name, { children_count: 10 });
  const { id } = await addGuest(request, other, { children_count: 10 });
  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  const dialog = page.getByRole("dialog", { name: ro("Edit guest") });
  await openDialog(
    page
      .getByRole("row")
      .filter({ hasText: name })
      .getByRole("button", { name: ro("Edit") }),
    dialog,
  );

  // Picking the plus-one already says why the two can't be linked, and so does saving.
  await dialog.getByRole("combobox", { name: ro("Plus-one") }).fill(other);
  await dialog.getByRole("option", { name: other }).click();
  await expect(dialog.getByText(tooMany(20))).toBeVisible();
  await dialog.getByRole("button", { name: ro("Save changes") }).click();
  await expect(dialog.getByRole("alert")).toHaveText(tooMany(20));
  await expectNoHorizontalScroll(page);

  // Without children on this guest there are 10 together: saved in one go.
  await dialog.getByLabel(ro("Children coming")).and(dialog.getByRole("textbox")).fill("0");
  await expect(dialog.getByRole("button", { name: ro("One child more") })).toBeDisabled();
  await dialog.getByRole("button", { name: ro("Save changes") }).click();
  await expect(dialog).toBeHidden();
  const guests = (await (await request.get("/api/v1/guests?limit=1000")).json()) as Array<Record<string, unknown>>;
  expect(guests.find((guest) => guest.name === name)).toMatchObject({ partner_id: id, children_count: 0 });
  expect(guests.find((guest) => guest.id === id)).toMatchObject({ children_count: 10 });
});

test("saving a guest keeps what was changed elsewhere while the form was open", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Raluca");
  const { id } = await addGuest(request, name);
  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  const dialog = page.getByRole("dialog", { name: ro("Edit guest") });
  await openDialog(
    page
      .getByRole("row")
      .filter({ hasText: name })
      .getByRole("button", { name: ro("Edit") }),
    dialog,
  );

  // Meanwhile the menu and the children change, as when the guest answers on their link.
  const newer = { menu_type: "vegetarian", children_menus: ["child", "child"] };
  expect((await request.patch(`/api/v1/guests/${id}`, { data: newer })).ok()).toBeTruthy();

  await dialog.getByLabel(ro("Private notes")).fill("Vine târziu");
  await dialog.getByRole("button", { name: ro("Save changes") }).click();
  await expect(dialog).toBeHidden();
  expect(await (await request.get(`/api/v1/guests/${id}`)).json()).toMatchObject({ ...newer, notes: "Vine târziu" });
});

test("a new pair keeps the answer that is picked, and a name nobody was picked for isn't lost", async ({
  page,
  request,
}, testInfo) => {
  const [name, other] = [uniqueName(testInfo, "Bianca"), uniqueName(testInfo, "Răzvan")];
  await addGuest(request, name);
  const { id } = await addGuest(request, other, { rsvp_status: "no" });
  const dialog = await openGuest(page, name);
  const plusOne = dialog.getByRole("combobox", { name: ro("Plus-one") });
  const save = dialog.getByRole("button", { name: ro("Save changes") });

  await plusOne.fill("Nimeni Cunoscut");
  await save.click();
  await expect(dialog.getByRole("alert")).toHaveText(ro("Check the fields marked in red."));

  await plusOne.fill(other);
  await dialog.getByRole("option", { name: other }).click();
  const kept = dialog.getByLabel(ro("Which answer do they keep?"));
  await expectNoHorizontalScroll(page);
  await save.click();
  await expect(kept).toHaveAttribute("aria-invalid", "true");
  await kept.selectOption("no");
  await save.click();
  await expect(dialog).toBeHidden();
  const paired = await request.get(`/api/v1/guests/by-exact-name/${encodeURIComponent(name)}`);
  expect(await paired.json()).toMatchObject({ rsvp_status: "no", partner_id: id });
});

test("a name that isn't on the list is added as a new guest", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Corina");
  await addGuest(request, name);
  const dialog = await openGuest(page, name);
  await dialog.getByRole("combobox", { name: ro("Plus-one") }).fill("Sever Exemplu");
  await dialog.getByRole("option", { name: ro('Add "{name}" as a new guest', { name: "Sever Exemplu" }) }).click();
  const added = dialog.locator('[name="new_partner_name"]');
  await expect(added).toHaveValue("Sever Exemplu");
  await expect(added).toBeFocused();
});

test("taking a pair apart keeps what was typed in the form", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Ioana");
  await addGuest(request, name, { plus_one: true, partner: { name: "Bogdan Exemplu", menu_type: "standard" } });
  const dialog = await openGuest(page, name);
  await dialog.getByLabel(ro("Notes")).fill("Stă lângă ușă");
  await dialog.getByRole("button", { name: ro("Unlink {name}", { name: "Bogdan Exemplu" }) }).click();
  const question = page.getByRole("dialog", { name: ro("Unlink {a} and {b}?", { a: name, b: "Bogdan Exemplu" }) });
  await question.getByRole("button", { name: ro("Unlink"), exact: true }).click();
  await expect(question).toBeHidden();
  await expect(dialog.getByRole("combobox", { name: ro("Plus-one") })).toBeVisible();
  await expect(dialog.getByLabel(ro("Notes"))).toHaveValue("Stă lângă ușă");
  await dialog.getByRole("button", { name: ro("Save changes") }).click();
  await expect(dialog).toBeHidden();
});

test("an answer reached with the arrow keys is saved with Enter, not on the way", async ({
  page,
  request,
}, testInfo) => {
  const name = uniqueName(testInfo, "Cezar");
  await addGuest(request, name, { rsvp_status: "yes" });
  const sent: unknown[] = [];
  page.on("request", (one) => one.url().endsWith("/rsvp") && sent.push(one.postDataJSON()));
  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  const answer = page.getByRole("combobox", { name: ro("RSVP for {name}", { name }) });
  await answer.focus();
  await answer.press("ArrowDown");
  // On a Mac the arrow opens the list instead of changing the answer.
  test.skip((await answer.inputValue()) === "yes", "the arrow keys don't change a closed list here");
  await expect(page.getByText(ro("Not saved yet: Enter saves it, Esc takes it back."))).toBeVisible();
  await answer.press("Escape");
  await expect(answer).toHaveValue("yes");
  expect(sent).toEqual([]);
  await answer.press("ArrowDown");
  await answer.press("Enter");
  await expect(page.getByRole("status")).toContainText(ro("RSVP updated for the guest and their plus-one."));
  expect(sent).toEqual([{ status: "no" }]);
  await expect(answer).toBeFocused();
});
