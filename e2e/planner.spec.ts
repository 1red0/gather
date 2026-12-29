import { expect, test, type Locator, type Page } from "@playwright/test";

import { addGuest, expectDownload, expectNoHorizontalScroll, ro, showTables, uniqueName } from "./helpers";
import { MOCK_COUPLE, MOCK_TABLE, MOCK_VENUES } from "./mock-data";

/** The planner screens beyond plain lists: seating, budget, dashboard, event, exports. */

/** Opens a table's card when it is folded (on a phone). */
async function openTable(page: Page, title: RegExp) {
  const heading = page.getByRole("button", { name: title }).and(page.locator("[aria-expanded]"));
  if ((await heading.getAttribute("aria-expanded")) === "false") await heading.click();
}

/**
 * Drags a table on the room plan a little: a new one starts with a free aisle
 * around it (0.9 m), and on a phone 10 px is already over half a metre. Any
 * further and it can land under another test's table, where a tap can't reach it.
 */
async function dragALittle(page: Page, table: Locator) {
  await table.scrollIntoViewIfNeeded();
  const box = (await table.boundingBox())!;
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (let step = 1; step <= 5; step++) await page.mouse.move(start.x - step * 1.6, start.y + step * 1.2);
  await page.mouse.up();
}

test("seating: a confirmed guest is seated at a table and taken off again", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Sorin");
  const guest = await addGuest(request, name, { rsvp_status: "yes" });
  const tableOf = async () =>
    ((await (await request.get(`/api/v1/guests/${guest.id}`)).json()) as { table_id: number | null }).table_id;

  await page.goto("/seating");
  await page.getByRole("searchbox").fill(name);
  await page
    .getByRole("button", { name: new RegExp(name) })
    .first()
    .click();
  const bar = page.getByRole("region", { name: ro("Seat the selected guest") });
  const picker = bar.getByLabel(ro("Table"));
  const option = picker.locator("option").filter({ hasText: MOCK_TABLE });
  await picker.selectOption(await option.getAttribute("value"));
  await bar.getByRole("button", { name: ro("Seat"), exact: true }).click();
  await expect.poll(tableOf).not.toBeNull();
  await expectNoHorizontalScroll(page);

  // On a phone, the tables are on their own tab.
  await page.goto("/seating");
  await showTables(page);
  await openTable(page, new RegExp(MOCK_TABLE));
  await page
    .getByRole("button", { name: new RegExp(name) })
    .first()
    .click();
  await page
    .getByRole("region", { name: ro("Seat the selected guest") })
    .getByRole("button", { name: ro("Unseat") })
    .click();
  await expect.poll(tableOf).toBeNull();
});

test("seating: a table is added, edited, deleted and brought back", async ({ page }, testInfo) => {
  const name = uniqueName(testInfo, "Masa");
  await page.goto("/seating");
  await expect(page.getByRole("complementary", { name: ro("Guests without a table") })).toBeAttached();

  // Add (the button works on a phone too, without switching tabs)
  await expect(async () => {
    await page.getByRole("button", { name: ro("Add table") }).click();
    await expect(page.getByRole("dialog", { name: ro("Add table") })).toBeVisible({ timeout: 1000 });
  }).toPass();
  const addDialog = page.getByRole("dialog", { name: ro("Add table") });
  await addDialog.getByLabel(ro("Optional name")).fill(name);
  await addDialog.getByLabel(new RegExp(`^${ro("Table type")}`)).selectOption("guests");
  // Any size from 2 to 15 seats, not only 8 or 10
  await addDialog.getByLabel(new RegExp(`^${ro("Seat capacity")}`)).fill("12");
  await expectNoHorizontalScroll(page);
  await addDialog.getByRole("button", { name: ro("Save details") }).click();
  await expect(addDialog).toBeHidden();
  await expect(page.getByRole("status")).toContainText(ro("Table added."));

  await showTables(page);
  const card = page.locator("article.seat-table").filter({ hasText: name });
  await expect(card).toHaveCount(1);
  await expect(card.locator(".seat-count")).toHaveText("0/12");
  await openTable(page, new RegExp(name));

  // Edit its notes and its number: 1 is the wedding party table's
  const notes = `${name} lângă fereastră`;
  // A number no other test (or browser) picks, from the unique name.
  const number = 100 + [...name].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 800, 0);
  await card.getByRole("button", { name: new RegExp(`^${ro("Edit")}: `) }).click();
  const editDialog = page.getByRole("dialog", { name: ro("Edit table") });
  await editDialog.getByLabel(new RegExp(`^${ro("Private notes")}`)).fill(notes);
  const numberField = editDialog.getByLabel(new RegExp(`^${ro("Table number")}`));
  await numberField.fill("1");
  await editDialog.getByRole("button", { name: ro("Save changes") }).click();
  await expect(editDialog.getByRole("alert")).toContainText(
    ro("Table {1} is kept for the wedding party table").replace("{1}", "1"),
  );
  await numberField.fill(String(number));
  await editDialog.getByRole("button", { name: ro("Save changes") }).click();
  await expect(editDialog).toBeHidden();
  await expect(page.getByRole("status")).toContainText(ro("Table updated."));
  await expect(card).toContainText(notes);
  await expect(card.locator(".seat-table-name")).toHaveText(`${ro("Table {id}", { id: number })} · ${name}`);

  // Delete: no confirmation box, the message offers Undo instead
  await card.getByRole("button", { name: new RegExp(`^${ro("Delete")}: `) }).click();
  await expect(page.getByRole("status")).toContainText(ro("Table deleted."));
  await expect(card).toHaveCount(0);

  // Undo from History
  await page.goto("/history");
  const entry = page
    .locator(".history-item")
    .filter({ hasText: name })
    .filter({ hasText: ro("Deleted") })
    .first();
  await entry.getByRole("button", { name: ro("Revert") }).click();
  await expect(page.getByRole("status")).toContainText(ro("Change reverted."));
  await page.goto("/seating");
  await showTables(page);
  await expect(page.locator("article.seat-table").filter({ hasText: name })).toHaveCount(1);
});

test("seating: the plan downloads as a PDF and a CSV", async ({ page }) => {
  await page.goto("/seating");
  await showTables(page);
  await openTable(page, /^Masa 1 /);
  await expect(page.getByRole("button", { name: new RegExp(MOCK_COUPLE.bride) }).first()).toBeVisible();
  const pdf = await expectDownload(page, () => page.getByRole("button", { name: ro("Export PDF") }).click(), "pdf");
  // With the drawings of the look (vines, unless the couple picks another); a PDF without them is plain.
  expect(pdf.includes("/Subtype /Image")).toBe(true);
  const csv = await expectDownload(page, () => page.getByRole("link", { name: ro("Download CSV") }).click(), "csv");
  expect(csv.toString("utf8")).toContain(MOCK_COUPLE.bride);
});

test("seating: the page buttons keep their size while the PDF is made", async ({ page }) => {
  // Hold the export's event lookup so the button stays busy while we measure.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/v1/event", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/seating");
  await showTables(page);
  const buttons = page.locator(".seating-actions > *");
  const sizes = () =>
    buttons.evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().width)));
  const exportButton = page.getByRole("button", { name: ro("Export PDF") });
  await expect(exportButton).toBeEnabled();
  const before = await sizes();

  const download = page.waitForEvent("download");
  await exportButton.click();
  await expect(exportButton).toHaveAttribute("aria-busy", "true");
  expect(await sizes()).toEqual(before);
  await expectNoHorizontalScroll(page);

  release();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
});

test("room plan: a table is dragged to a new spot, a room item is added and labelled, and the plan exports", async ({
  page,
  request,
}, testInfo) => {
  const name = uniqueName(testInfo, "Plan");
  const created = await request.post("/api/v1/tables", { data: { table_type: "guests", capacity: 8, name } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id } = (await created.json()) as { id: number };
  const tableRow = async () =>
    (await (await request.get(`/api/v1/tables/${id}`)).json()) as { plan_x: number | null; plan_y: number | null };

  await page.goto("/seating");
  await showTables(page);
  await page.getByRole("radio", { name: ro("Room plan") }).click();
  const plan = page.getByRole("group", { name: ro("Room plan") });
  await expect(plan).toBeVisible();
  await expectNoHorizontalScroll(page);

  const table = plan.getByRole("button", { name: new RegExp(`· ${name},`) });
  const before = await tableRow();
  await dragALittle(page, table);
  await expect(page.getByRole("status").filter({ hasText: name })).toBeVisible();
  await expect.poll(async () => (await tableRow()).plan_x).not.toBeNull();
  const after = await tableRow();
  expect(after.plan_x === before.plan_x && after.plan_y === before.plan_y).toBe(false);
  // A tap opens it: who sits there.
  await table.click();
  await expect(page.getByRole("region", { name: new RegExp(name) })).toContainText(ro("Empty table"));
  await page
    .getByRole("region", { name: new RegExp(name) })
    .getByRole("button", { name: ro("Close") })
    .click();

  // A bar, with its own label.
  const label = uniqueName(testInfo, "Bar");
  await page.getByLabel(ro("Add to the room")).selectOption("bar");
  const panel = page.getByRole("region", { name: ro("Bar") });
  await panel.getByLabel(ro("Label")).fill(label);
  await panel.getByLabel(ro("Label")).press("Enter");
  await expect(plan.getByRole("button", { name: new RegExp(label) })).toBeVisible();
  await expect
    .poll(async () =>
      (
        (await (await request.get("/api/v1/room")).json()) as { features: Array<{ label: string | null }> }
      ).features.some((item) => item.label === label),
    )
    .toBe(true);

  await expectDownload(page, () => page.getByRole("button", { name: ro("Export PDF") }).click(), "pdf");

  // Removed again, from its panel.
  await page
    .getByRole("region", { name: label })
    .getByRole("button", { name: new RegExp(`^${ro("Delete")}: `) })
    .click();
  await expect(plan.getByRole("button", { name: new RegExp(label) })).toHaveCount(0);
});

test("room plan: a table can be dragged after someone else deleted another one", async ({
  page,
  request,
}, testInfo) => {
  const add = async (label: string) => {
    const name = uniqueName(testInfo, label);
    const created = await request.post("/api/v1/tables", { data: { table_type: "guests", capacity: 8, name } });
    expect(created.ok(), await created.text()).toBeTruthy();
    return { name, id: ((await created.json()) as { id: number }).id };
  };
  const kept = await add("Kept");
  const gone = await add("Gone");

  await page.goto("/seating");
  await showTables(page);
  await page.getByRole("radio", { name: ro("Room plan") }).click();
  const plan = page.getByRole("group", { name: ro("Room plan") });
  const onPlan = (name: string) => plan.getByRole("button", { name: new RegExp(`· ${name},`) });
  await expect(onPlan(gone.name)).toBeVisible();

  // Deleted elsewhere while this page still shows it: the drag is saved, and the deleted table leaves the plan.
  expect((await request.delete(`/api/v1/tables/${gone.id}`)).ok()).toBe(true);
  await dragALittle(page, onPlan(kept.name));
  await expect(page.getByRole("status").filter({ hasText: kept.name })).toBeVisible();
  await expect(onPlan(gone.name)).toHaveCount(0);
  expect(
    ((await (await request.get(`/api/v1/tables/${kept.id}`)).json()) as { plan_x: number | null }).plan_x,
  ).not.toBeNull();

  // The dragged table itself is gone: the page says so and takes it off the plan.
  expect((await request.delete(`/api/v1/tables/${kept.id}`)).ok()).toBe(true);
  await dragALittle(page, onPlan(kept.name));
  await expect(page.getByText(ro("Table not found"))).toBeVisible();
  await expect(onPlan(kept.name)).toHaveCount(0);
});

test("budget: totals include the venues, and download as a PDF", async ({ page }) => {
  await page.goto("/expenses");
  // The church and City Hall fees are in the cost details.
  for (const fee of [MOCK_VENUES.church.fees[0].name, MOCK_VENUES.cityHall.fees[0].name]) {
    await expect(page.getByText(fee).first()).toBeVisible();
  }
  const total = page.getByText(/RON$/).first();
  await expect(total).not.toHaveText(/^0,00 RON$/);
  await expectNoHorizontalScroll(page);
  await expectDownload(page, () => page.getByRole("button", { name: ro("Export PDF") }).click(), "pdf");

  // The dress costs 4000, 1000 of it paid: its own page says what is left.
  await page.goto("/attires");
  await expect(page.getByRole("row").filter({ hasText: "Rochie exemplu" })).toContainText(/Rămas de plată: 3\.000,00/);
});

test("dashboard: counts everyone and exports the children report", async ({ page, request }, testInfo) => {
  // The report downloads only when someone brings children.
  await addGuest(request, uniqueName(testInfo, "Irina"), { children_count: 1, children_menus: ["child"] });
  await page.goto("/dashboard");
  // At least the 7 mock guests (other tests add more while this runs).
  const guests = page
    .getByRole("article")
    .filter({ hasText: ro("Guests") })
    .first()
    .locator("strong");
  await expect.poll(async () => Number(await guests.textContent())).toBeGreaterThanOrEqual(7);
  await expect(page.getByRole("rowheader", { name: ro("Restaurant") })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await expectDownload(page, () => page.getByRole("button", { name: ro("Export PDF") }).click(), "pdf");
  await expectDownload(page, () => page.getByRole("link", { name: ro("Download CSV") }).click(), "csv");
});

test("event: shows the chosen venues and saves a new time", async ({ page, request }) => {
  await page.goto("/event");
  const party = page.getByRole("group", { name: new RegExp(ro("Restaurant")) }).first();
  await expect(party.getByRole("combobox")).toHaveValue(/\d+/);
  await expect(party.getByRole("combobox").locator("option:checked")).toHaveText(MOCK_VENUES.restaurant.name);

  const before = (await (await request.get("/api/v1/event")).json()) as { event_time: string };
  const time = party.getByLabel(ro("Time"), { exact: true });
  await time.fill(before.event_time === "18:00" ? "18:30" : "18:00");
  await page.getByRole("button", { name: ro("Save changes"), exact: true }).click();
  await expect
    .poll(async () => ((await (await request.get("/api/v1/event")).json()) as { event_time: string }).event_time)
    .not.toBe(before.event_time);
  await expectNoHorizontalScroll(page);
});

test("event: guests are invited to the church ceremony", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Bogdan");
  const guest = await addGuest(request, name);
  await page.goto("/event");
  const church = page.getByRole("region", { name: ro("Coming to the church") });
  await church.getByRole("searchbox").fill(name);
  await church.getByRole("checkbox", { name }).check();
  await church.getByRole("button", { name: ro("Save list") }).click();
  await expect
    .poll(
      async () =>
        ((await (await request.get(`/api/v1/guests/${guest.id}`)).json()) as { attends_church: boolean })
          .attends_church,
    )
    .toBe(true);
});

test("signing out ends the session", async ({ browser }, testInfo) => {
  // Its own session, so the other tests stay signed in.
  const context = await browser.newContext({ ...testInfo.project.use, storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  const { E2E_USER } = await import("./user");
  await page.goto("/login");
  await page.getByLabel(ro("Username")).fill(E2E_USER.username);
  await page.getByLabel(ro("Password")).fill(E2E_USER.password);
  await page.getByRole("button", { name: ro("Sign in") }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  const menu = page.getByRole("button", { name: ro("Open menu") });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("button", { name: ro("Sign out") }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/guests");
  await expect(page).toHaveURL(/\/login\?next=%2Fguests$/);
  await context.close();
});

test("venues: the final drinks price shows the real price per person next to the estimate", async ({
  page,
  request,
}, testInfo) => {
  const name = uniqueName(testInfo, "Restaurant");
  const created = await request.post("/api/v1/venues", { data: { name, price_drinks: 100 } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id } = (await created.json()) as { id: number };

  await page.goto("/venues");
  const row = page.getByRole("row", { name: new RegExp(name) });
  await expect(async () => {
    await row.getByRole("button", { name: ro("Edit") }).click();
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const dialog = page.getByRole("dialog");
  const final = dialog.getByLabel(new RegExp(ro("Final drinks price, in total")));
  // Only an estimated price has a final one.
  await expect(final).toHaveCount(0);
  await dialog.getByLabel(new RegExp(ro("Drinks pricing"))).selectOption("average_per_person");
  await final.fill("100000");
  const comparison = dialog.getByRole("group", { name: ro("Drinks per person") });
  await expect(comparison).toContainText(ro("Real per person"));
  await expect(comparison).toContainText(/mai mult de persoană/);
  await expectNoHorizontalScroll(page);
  await dialog.getByRole("button", { name: ro("Save changes") }).click();

  await expect(row).toContainText(ro("Drinks, real price per person"));
  await expect(row).toContainText(/100\.000,00/);
  await expectNoHorizontalScroll(page);
  await request.delete(`/api/v1/venues/${id}`);
});

test("a list that can't be loaded says why, and loads on another try", async ({ page }) => {
  await page.route("**/api/v1/tasks?*", (route) => route.abort());
  await page.goto("/tasks");
  const problem = page.getByRole("alert").filter({ hasText: ro("Could not load this list.") });
  await expect(problem).toBeVisible();
  await page.unroute("**/api/v1/tasks?*");
  await problem.getByRole("button", { name: ro("Try again") }).click();
  await expect(problem).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
