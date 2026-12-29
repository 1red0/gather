import { expect, test } from "@playwright/test";

import { addGuest, expectDownload, expectNoHorizontalScroll, openDialog, ro, uniqueName } from "./helpers";
import { MOCK_COUPLE } from "./mock-data";

const tooMany = (total: number) =>
  ro(
    "That makes {1} children, and a guest and their plus-one can bring at most {2} together. Lower the number of children first.",
    { 1: total, 2: 10 },
  );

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
  await dialog.getByRole("button", { name: ro("Save details") }).click();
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
  const save = dialog.getByRole("button", { name: ro("Save details") });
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
  await dialog.getByRole("button", { name: ro("Save details") }).click();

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

test("the guest list shows the mock guests", async ({ page }) => {
  await page.goto("/guests");
  for (const name of ["Ioana Exemplu", "Mihai Exemplu", "Elena Fictiv"]) {
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
  }
  await expectNoHorizontalScroll(page);
});

test("the guest list shows 25 at a time, the wedding party first", async ({ page }) => {
  // Its own list, so the other tests' guests don't change what is on each page.
  const guest = (id: number, name: string, guest_type = "friend", partner_id: number | null = null) => ({
    id,
    name,
    guest_type,
    partner_id,
    guest_side: "bride",
    menu_type: "standard",
    rsvp_status: "pending",
    children_count: 0,
    children_menus: [],
  });
  const others = Array.from({ length: 26 }, (_, index) =>
    guest(index + 1, `Invitat ${String(index + 1).padStart(2, "0")}`, "friend", index === 0 ? 2 : null),
  );
  const party = [
    guest(40, "Nașul Test", "godparent"),
    guest(41, "Mirele Test", "groom", 42),
    guest(42, "Mireasa Test", "bride"),
  ];
  await page.route("**/api/v1/guests?*", (route) => route.fulfill({ json: [...others, ...party] }));
  await page.goto("/guests");

  const names = page.locator(".guest-name");
  await expect(names).toHaveCount(25);
  expect((await names.allTextContents()).slice(0, 4)).toEqual([
    "Mireasa Test",
    "Mirele Test",
    "Nașul Test",
    "Invitat 01",
  ]);
  // Both of a pair say who they come with.
  await expect(page.getByText(ro("Comes with {name}", { name: "Invitat 02" }))).toBeVisible();
  await expect(page.getByText(ro("Comes with {name}", { name: "Invitat 01" }))).toBeVisible();

  const pages = page.getByRole("navigation", { name: ro("List pages") });
  await expect(pages.getByRole("button", { name: ro("Previous page") })).toBeDisabled();
  await pages.getByRole("button", { name: ro("Next page") }).click();
  await expect(names).toHaveText(["Invitat 23", "Invitat 24", "Invitat 25", "Invitat 26"]);
  await expect(pages.getByRole("button", { name: ro("Page {n}", { n: 2 }) })).toHaveAttribute("aria-current", "page");
  await expect(pages.getByRole("button", { name: ro("Next page") })).toBeDisabled();
  await expectNoHorizontalScroll(page);

  await pages.getByRole("button", { name: ro("First page") }).click();
  await expect(names).toHaveCount(25);
  await expect(pages.getByRole("button", { name: ro("First page") })).toBeDisabled();
  await pages.getByRole("button", { name: ro("Page {n}", { n: 2 }) }).click();
  await expect(names).toHaveCount(4);

  await pages.getByRole("button", { name: ro("Show all") }).click();
  await expect(names).toHaveCount(29);
  await pages.getByRole("button", { name: ro("Show {n} per page", { n: 25 }) }).click();
  await expect(names).toHaveCount(25);

  // A search looks through every page and keeps the list's own order.
  await page.getByRole("searchbox").fill("test");
  await expect(names).toHaveText(["Nașul Test", "Mirele Test", "Mireasa Test"]);
  await expect(pages).toHaveCount(0);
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
  await dialog.getByRole("button", { name: ro("Save details") }).click();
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
    await dialog.getByRole("button", { name: ro("Save details") }).click();
    await expect(dialog.getByRole("alert")).toHaveText(ro("Fill in the fields marked in red."));
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expectNoHorizontalScroll(page);
    expect(sent).toEqual([]);

    await name.fill("A Doua Test");
    await partner
      .getByRole("radiogroup", { name: ro("Menu") })
      .getByLabel(ro("Vegetarian"))
      .check();
    await dialog.getByRole("button", { name: ro("Save details") }).click();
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

test("the couple renames a guest and then deletes them", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Gelu");
  const guest = await addGuest(request, name);
  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  const row = page.getByRole("row").filter({ hasText: name });
  await row.getByRole("button", { name: ro("Edit") }).click();
  const dialog = page.getByRole("dialog");
  const renamed = `${name} Pop`;
  await dialog.getByLabel(ro("Full name")).first().fill(renamed);
  await dialog.getByRole("button", { name: ro("Save changes") }).click();
  await expect(dialog).toBeHidden();
  await expect
    .poll(async () => ((await (await request.get(`/api/v1/guests/${guest.id}`)).json()) as { name: string }).name)
    .toBe(renamed);

  await page
    .getByRole("row")
    .filter({ hasText: renamed })
    .getByRole("button", { name: ro("Delete") })
    .click();
  // It can't be undone, so it asks first.
  const question = page.getByRole("dialog", { name: ro("Delete {name}?", { name: renamed }) });
  await expect(question).toContainText(
    ro("Everything about them is erased, from the history too. This can't be undone."),
  );
  await expectNoHorizontalScroll(page);
  await question.getByRole("button", { name: ro("Delete permanently") }).click();
  await expect(page.getByRole("status")).toContainText(ro("Guest deleted."));
  await expect(page.getByRole("status").getByRole("button", { name: ro("Undo") })).toHaveCount(0);
  expect((await request.get(`/api/v1/guests/${guest.id}`)).status()).toBe(404);
  expect(await (await request.get("/api/v1/history?limit=100")).text()).not.toContain(name);
});

test("the couple gets a guest's private RSVP link", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Lavinia");
  await addGuest(request, name);
  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  await page
    .getByRole("row")
    .filter({ hasText: name })
    .getByRole("button", { name: new RegExp(`^${ro("RSVP link")}`) })
    .click();
  // Copied straight away where the browser allows it, otherwise shown with its own Copy button.
  const copied = page
    .getByRole("status")
    .filter({ hasText: ro("RSVP link for {name} copied. Send it by message or email.", { name }) });
  const dialog = page.getByRole("dialog", { name: ro("RSVP link for {name}:", { name }) });
  await expect(copied.or(dialog)).toBeVisible();
  if (await dialog.isVisible()) {
    await expect(dialog.getByRole("textbox", { name: ro("RSVP link") })).toHaveValue(/\/rsvp\/[\w-]{20,}$/);
    await expectNoHorizontalScroll(page);
    await dialog.getByRole("button", { name: ro("Close dialog") }).click();
    await expect(dialog).toBeHidden();
  }
});

test("a first RSVP link shows up even when the browser never finishes the copy", async ({
  page,
  request,
}, testInfo) => {
  // Some browsers leave a copy started on the tap pending while the link is
  // still being made: the list must refresh and the link must still be shown.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { write: () => new Promise(() => {}), writeText: () => Promise.reject(new Error("NotAllowedError")) },
    });
    document.execCommand = () => false;
  });
  const name = uniqueName(testInfo, "Sorina");
  await addGuest(request, name);
  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  const row = page.getByRole("row").filter({ hasText: name });
  await row.getByRole("button", { name: `${ro("RSVP link")}: ${ro("No link yet")}` }).click();
  const dialog = page.getByRole("dialog", { name: ro("RSVP link for {name}:", { name }) });
  await expect(dialog.getByRole("textbox", { name: ro("RSVP link") })).toHaveValue(/\/rsvp\/[\w-]{20,}$/);
  await dialog.getByRole("button", { name: ro("Close dialog") }).click();
  await expect(
    row.getByRole("button", { name: `${ro("RSVP link")}: ${ro("Link created, no online reply")}` }),
  ).toBeVisible();
});

test("a guest's RSVP link is copied on the first tap where the Clipboard API never answers", async ({
  page,
  request,
}, testInfo) => {
  // Chrome on iPhone holds Clipboard API calls until the app approves them.
  await page.addInitScript(() => {
    const never = () => new Promise(() => {});
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { write: never, writeText: never } });
    document.addEventListener("copy", (event) => {
      const field = event.target as HTMLTextAreaElement;
      document.documentElement.dataset.copied = field.value.slice(field.selectionStart, field.selectionEnd);
    });
  });
  const name = uniqueName(testInfo, "Ilinca");
  const guest = await addGuest(request, name);
  const { token } = (await (await request.post(`/api/v1/guests/${guest.id}/rsvp-link`)).json()) as { token: string };
  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  // Nothing to wait for: the link is already in the list.
  await page.route("**/rsvp-link", (route) => route.abort());
  await page
    .getByRole("row")
    .filter({ hasText: name })
    .getByRole("button", { name: new RegExp(`^${ro("RSVP link")}`) })
    .click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: ro("RSVP link for {name} copied. Send it by message or email.", { name }) }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-copied", new RegExp(`/rsvp/${token}$`));
});

test("the guest list downloads as a CSV", async ({ page }) => {
  await page.goto("/guests");
  const csv = await expectDownload(page, () => page.getByRole("link", { name: ro("Download CSV") }).click(), "csv");
  expect(csv.toString("utf8")).toContain("Ioana Exemplu");
});

test("the guest list downloads as a PDF", async ({ page }) => {
  await page.goto("/guests");
  await expectDownload(page, () => page.getByRole("button", { name: ro("Export PDF") }).click(), "pdf");
});

test("the couple and godparents get no RSVP link", async ({ page }) => {
  await page.goto("/guests");
  await page.getByRole("searchbox").fill(MOCK_COUPLE.bride);
  // The bride's row and the groom's (shown as her partner).
  const rows = page.getByRole("row").filter({ hasText: MOCK_COUPLE.bride });
  await expect(rows).toHaveCount(2);
  await expect(rows.getByRole("button", { name: new RegExp(`^${ro("RSVP link")}`) })).toHaveCount(0);
  await expect(rows.first().getByRole("button", { name: ro("Edit") })).toBeVisible();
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
