import { expect, test, type Page } from "@playwright/test";

import {
  addGuest,
  expectNoHorizontalScroll,
  expectZip,
  joinWedding,
  openMenu,
  OWN_PASSWORD,
  pickAction,
  ro,
  rsvpLink,
  uniqueName,
  openMore,
} from "./helpers";

/** The open wedding's name in the menu, which leads to the Weddings page. */
const weddingLink = async (page: Page) => (await openMenu(page)).getByRole("link", { name: ro("Weddings") });

/**
 * Someone who was added to the couple's wedding makes one of their own and
 * goes from one to the other. With an account and a session of their own: a
 * session opens one wedding, and the other tests share theirs.
 */
test("weddings: a member makes their own, switches between the two and deletes it", async ({
  page,
  browser,
}, testInfo) => {
  const username = `e2e-nunti-${testInfo.project.name}-${testInfo.retry}`;
  const { id, context: theirs } = await joinWedding(browser, testInfo, page.request, username);
  const other = await theirs.newPage();
  await other.goto("/dashboard");

  // The wedding they were added to is the only one, shared with them.
  await (await weddingLink(other)).click();
  const shared = other.getByRole("region", { name: ro("Other people's weddings") }).getByRole("listitem");
  await expect(shared).toHaveCount(1);
  await expect(shared).toContainText(ro("Viewer"));
  await expect(shared).toContainText(ro("Open now"));
  await expect(other.getByRole("region", { name: ro("My events") })).toHaveCount(0);

  const name = uniqueName(testInfo, "Nunta");
  await other.getByRole("button", { name: ro("New wedding") }).click();
  let dialog = other.getByRole("dialog");
  await dialog.getByLabel(ro("Name")).fill(name);
  await dialog.getByLabel(ro("Date")).fill("2099-06-12");
  await expectNoHorizontalScroll(other);
  await dialog.getByRole("button", { name: ro("Create") }).click();

  // Theirs opens: empty, and they may change it.
  await expect(other).toHaveURL(/\/dashboard$/);
  await expect(await weddingLink(other)).toContainText(name);
  await other.goto("/guests");
  await expect(other.getByRole("button", { name: ro("Add guest") })).toBeVisible();
  await expect(other.getByText("Maria", { exact: false })).toHaveCount(0);

  // With two weddings, signing in asks which one.
  await theirs.clearCookies();
  await other.goto("/login");
  await other.locator('input[name="username"]').fill(username);
  await other.locator('input[name="password"]').fill(OWN_PASSWORD);
  await other.locator('button[type="submit"]').click();
  await expect(other).toHaveURL(/\/weddings$/);
  const own = other.getByRole("region", { name: ro("My events") }).getByRole("listitem", { name });
  await own.getByRole("button", { name: ro("Open"), exact: true }).click();
  await expect(other).toHaveURL(/\/dashboard$/);
  await expect(await weddingLink(other)).toContainText(name);

  // And back to the couple's, which they only view.
  await other.goto("/weddings");
  await shared.getByRole("button", { name: ro("Open"), exact: true }).click();
  await expect(other).toHaveURL(/\/dashboard$/);
  await other.goto("/guests");
  await expect(other.getByRole("button", { name: ro("Add guest") })).toHaveCount(0);

  await other.goto("/weddings");
  await pickAction(own, name, ro("Delete"));
  dialog = other.getByRole("dialog");
  const confirm = dialog.getByRole("button", { name: ro("Delete for good") });
  // A copy of that wedding, although another one is open.
  const copy = await expectZip(other, () => dialog.getByRole("button", { name: ro("Download everything") }).click());
  expect(Object.keys(copy)).toEqual([
    "Invitați.csv",
    "Așezarea la mese.csv",
    "Copii.csv",
    "Mese.csv",
    "Furnizori.csv",
    "Plăți.csv",
    "De făcut.csv",
    "Planul zilei.csv",
  ]);
  expect(new TextDecoder().decode(copy["Invitați.csv"])).not.toContain("Maria");
  await expectNoHorizontalScroll(other);
  await expect(confirm).toBeDisabled();
  await dialog.getByRole("textbox").fill(name);
  await confirm.click();
  await expect(own).toHaveCount(0);
  await theirs.close();
  await page.request.delete(`/api/v1/members/${id}`);
});

test("handing over: the other person accepts first, and only then it is theirs", async ({
  page,
  browser,
}, testInfo) => {
  const suffix = `${testInfo.project.name}-${testInfo.retry}`;
  const { id, context: ours } = await joinWedding(browser, testInfo, page.request, `e2e-preda-${suffix}`);
  const name = uniqueName(testInfo, "Nunta");
  const made = await ours.request.post("/api/v1/weddings", { data: { name } });
  expect(made.ok(), await made.text()).toBeTruthy();
  const next = `e2e-preia-${suffix}`;
  const { context: theirs } = await joinWedding(browser, testInfo, ours.request, next);
  const card = (on: Page) => on.getByRole("listitem", { name });

  const owner = await ours.newPage();
  await owner.goto("/weddings");
  await pickAction(card(owner), name, ro("Hand it over"));
  const dialog = owner.getByRole("dialog");
  await expect(dialog).toContainText(ro("You can't take it back by yourself."));
  await expectNoHorizontalScroll(owner);
  const confirm = dialog.getByRole("button", { name: ro("Offer it to them") });
  await dialog.getByRole("combobox").selectOption(next);
  await expect(confirm).toBeDisabled();
  await dialog.getByRole("textbox").fill(name);
  await confirm.click();
  await expect(card(owner)).toContainText(
    ro("You offered it to {name}. It stays as it is until they accept.", { name: next }),
  );

  const other = await theirs.newPage();
  await other.goto("/weddings");
  await expectNoHorizontalScroll(other);
  await card(other)
    .getByRole("button", { name: ro("Take it over") })
    .click();
  await expect(other.getByRole("region", { name: ro("My events") }).getByRole("listitem", { name })).toBeVisible();
  await owner.reload();
  const given = owner.getByRole("region", { name: ro("Other people's weddings") }).getByRole("listitem", { name });
  await pickAction(given, name, ro("Leave"));
  await dialog.getByRole("button", { name: ro("Leave") }).click();
  await expect(given).toHaveCount(0);

  await ours.close();
  await theirs.close();
  await page.request.delete(`/api/v1/members/${id}`);
});

test("downloads: the CSV and PDF buttons stay off until there is something to download", async ({
  page,
  browser,
}, testInfo) => {
  const { id, context: theirs } = await joinWedding(
    browser,
    testInfo,
    page.request,
    `e2e-gol-${testInfo.project.name}-${testInfo.retry}`,
  );
  const name = uniqueName(testInfo, "Nunta");
  // Making it opens it: a wedding with nothing in it yet but its empty wedding party table.
  const made = await theirs.request.post("/api/v1/weddings", { data: { name } });
  expect(made.ok(), await made.text()).toBeTruthy();
  const other = await theirs.newPage();
  const off = (label: string) =>
    other.getByRole("button", { name: ro(label) }).and(other.getByTitle(ro("Nothing to download yet")));

  for (const address of ["/guests", "/seating"]) {
    await other.goto(address);
    await openMore(other);
    await expect(off("Download CSV")).toBeDisabled();
    await expect(off("Export PDF")).toBeDisabled();
    await expectNoHorizontalScroll(other);
  }
  await other.goto("/expenses");
  await openMore(other);
  await expect(off("Export PDF")).toBeDisabled();
  // The dashboard of a new wedding has first steps in place of its reports.
  await other.goto("/dashboard");
  await expect(other.getByRole("heading", { name: ro("First steps") })).toBeVisible();
  await expect(other.getByRole("button", { name: ro("Export PDF") })).toHaveCount(0);

  // The first guest turns on the guest list and the seating PDF, which lists who has no seat, but nothing else.
  await addGuest(theirs.request, uniqueName(testInfo, "Ana"));
  await other.goto("/guests");
  await openMore(other);
  await expect(other.getByRole("button", { name: ro("Download CSV") })).toBeVisible();
  await expect(other.getByRole("button", { name: ro("Export PDF") })).toBeEnabled();
  await other.goto("/seating");
  await expect(other.getByRole("button", { name: ro("Export PDF") })).toBeEnabled();
  await expect(off("Download CSV")).toBeDisabled();
  await other.goto("/dashboard");
  await expect(off("Download CSV")).toBeDisabled();
  await expect(off("Export PDF")).toBeDisabled();
  await expectNoHorizontalScroll(other);

  await theirs.close();
  await page.request.delete(`/api/v1/members/${id}`);
});

test("a cancelled wedding can only be looked at, and guests read that it no longer takes place", async ({
  page,
  browser,
}, testInfo) => {
  const { id, context: theirs } = await joinWedding(
    browser,
    testInfo,
    page.request,
    `e2e-anulata-${testInfo.project.name}-${testInfo.retry}`,
  );
  const name = uniqueName(testInfo, "Nunta");
  const made = await theirs.request.post("/api/v1/weddings", { data: { name, date: "2099-06-12" } });
  expect(made.ok(), await made.text()).toBeTruthy();
  const guest = await addGuest(theirs.request, uniqueName(testInfo, "Ana"));
  const link = await rsvpLink(theirs.request, guest.id);

  const other = await theirs.newPage();
  await other.goto("/weddings");
  const own = other.getByRole("region", { name: ro("My events") }).getByRole("listitem", { name });
  await pickAction(own, name, ro("Cancel the wedding"));
  await other
    .getByRole("dialog")
    .getByRole("button", { name: ro("Cancel the wedding") })
    .click();
  await expect(own).toContainText(ro("Cancelled"));
  await expectNoHorizontalScroll(other);

  await other.goto("/guests");
  await openMore(other);
  await expect(other.getByRole("button", { name: ro("Download CSV") })).toBeVisible();
  await expect(other.getByRole("button", { name: ro("Add guest") })).toHaveCount(0);
  await expectNoHorizontalScroll(other);

  const guestPage = await theirs.newPage();
  await guestPage.goto(link);
  await expect(guestPage.getByRole("heading", { name: ro("The wedding is no longer taking place") })).toBeVisible();

  await other.goto("/weddings");
  await pickAction(own, name, ro("The wedding is on again"));
  await other
    .getByRole("dialog")
    .getByRole("button", { name: ro("It is on again") })
    .click();
  await expect(own).not.toContainText(ro("Cancelled"));
  await guestPage.reload();
  await expect(guestPage.getByRole("button", { name: ro("Send my answer") })).toBeVisible();
  await theirs.close();
  await page.request.delete(`/api/v1/members/${id}`);
});
