/** The guest list: its pages, renaming and deleting, and its downloads. */
import { expect, test } from "@playwright/test";
import {
  addGuest,
  openDialog,
  expectDownload,
  expectNoHorizontalScroll,
  ro,
  uniqueName,
  openMore,
  searchFor,
  unfold,
} from "./helpers";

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

test("a very long list on a phone draws only the cards near the screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.route("**/api/v1/guests?*", async (route) => {
    const response = await route.fetch();
    const guests = (await response.json()) as Array<{ id: number; name: string }>;
    const like = guests.at(-1);
    const many = Array.from({ length: 300 }, (_, n) => ({ ...like, id: 100_000 + n, name: `Rând ${1000 + n}` }));
    await route.fulfill({ response, json: many });
  });
  await page.goto("/guests");
  await page.getByRole("button", { name: ro("Show all") }).click();
  const names = page.locator("td.cell-name");
  await expect(names.filter({ hasText: "Rând 1000" })).toBeVisible();
  expect(await names.count()).toBeLessThan(60);

  // The end of the list is there once it is scrolled to, and the start when coming back.
  await page.getByRole("navigation", { name: ro("List pages") }).scrollIntoViewIfNeeded();
  await expect(names.filter({ hasText: "Rând 1299" })).toBeVisible();
  await expect(names.filter({ hasText: "Rând 1000" })).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(names.filter({ hasText: "Rând 1000" })).toBeVisible();
});

test("the couple renames a guest and then deletes them", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Gelu");
  const guest = await addGuest(request, name);
  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  const row = page.getByRole("row").filter({ hasText: name });
  await unfold(row);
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

test("deleting one of a pair asks whether the plus-one goes too", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Gina");
  const partnerName = uniqueName(testInfo, "Horia");
  const partner = { name: partnerName, menu_type: "vegetarian" };
  const guest = await addGuest(request, name, { plus_one: true, partner });
  const { partner_id } = (await (await request.get(`/api/v1/guests/${guest.id}`)).json()) as { partner_id: number };
  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  const question = page.getByRole("dialog", { name: ro("Delete {name}?", { name }) });
  await openDialog(
    (await unfold(page.getByRole("row").filter({ has: page.getByText(name, { exact: true }) }))).getByRole("button", {
      name: ro("Delete"),
    }),
    question,
  );
  await expect(question).toContainText(partnerName);
  await expect(question.getByRole("button", { name: ro("Delete both") })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await question.getByRole("button", { name: ro("Delete only {name}", { name }) }).click();
  await expect(page.getByRole("status")).toContainText(ro("Guest deleted."));
  expect((await request.get(`/api/v1/guests/${guest.id}`)).status()).toBe(404);
  const kept: unknown = await (await request.get(`/api/v1/guests/${partner_id}`)).json();
  expect(kept).toMatchObject({ name: partnerName, partner_id: null, menu_type: "vegetarian" });
});

test("the guest list downloads as a CSV", async ({ page }) => {
  await page.goto("/guests");
  await openMore(page);
  const csv = await expectDownload(page, () => page.getByRole("button", { name: ro("Download CSV") }).click(), "csv");
  expect(csv.toString("utf8")).toContain("Ioana Exemplu");
});

test("the guest list downloads as a PDF: with tables, or whom the page shows with answers and phones", async ({
  page,
}) => {
  await page.goto("/guests");
  await openMore(page);
  const open = page.getByRole("button", { name: ro("Export PDF") });
  const dialog = page.getByRole("dialog");
  await openDialog(open, dialog);
  await expect(dialog.getByRole("radio")).toHaveCount(2);
  await expectDownload(page, () => dialog.getByRole("button", { name: ro("Export PDF") }).click(), "pdf");
  await expect(page.getByRole("status").filter({ hasText: "lista-invitati-" })).toBeVisible();

  await searchFor(page, "Ioana Exemplu");
  await openMore(page);
  await openDialog(open, dialog);
  await expect(
    dialog.getByRole("radio", { name: ro("Only the guest I see now, with answer and phone") }),
  ).toBeChecked();
  await expectNoHorizontalScroll(page);
  await expectDownload(page, () => dialog.getByRole("button", { name: ro("Export PDF") }).click(), "pdf");
  await expect(page.getByRole("status").filter({ hasText: "raspunsuri-si-telefoane-" })).toBeVisible();
});
