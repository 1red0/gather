/** Guests who have a table already: found by name, moved from the plan, and changing places. */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { addGuest, expectNoHorizontalScroll, ro, showTables, uniqueName } from "./helpers";

async function addTable(request: APIRequestContext, name: string, capacity: number) {
  const created = await request.post("/api/v1/tables", { data: { table_type: "guests", capacity, name } });
  expect(created.ok(), await created.text()).toBeTruthy();
  return ((await created.json()) as { id: number }).id;
}

const tableOf = async (request: APIRequestContext, id: number) =>
  ((await (await request.get(`/api/v1/guests/${id}`)).json()) as { table_id: number | null }).table_id;

const panelOf = (page: Page, table: string) => page.getByRole("region", { name: new RegExp(table) });
const seatBar = (page: Page) => page.getByRole("region", { name: ro("Seat the selected guest") });

test("seating: a seated guest is found by name, and their table opens on the plan", async ({
  page,
  request,
}, testInfo) => {
  const [title, name] = [uniqueName(testInfo, "Găsită"), uniqueName(testInfo, "Căutat")];
  await addGuest(request, name, { rsvp_status: "yes", table_id: await addTable(request, title, 4) });

  await page.goto("/seating");
  await page.getByRole("searchbox").fill(name);
  const found = page.getByRole("region", { name: ro("Seated"), exact: true });
  await expect(found).toContainText(title);
  await expectNoHorizontalScroll(page);
  await found.getByRole("button", { name: new RegExp(name) }).click();
  await expect(panelOf(page, title)).toContainText(name);

  // From the guest list as well: their table is a link to it.
  await page.goto("/guests");
  const link = page.getByRole("row").filter({ hasText: name }).locator(".table-link:visible");
  // Typed before the page is ready (WebKit is slower), the search is lost: type again until it filters.
  await expect(async () => {
    await page.getByRole("searchbox").fill(name);
    await expect(link).toBeVisible({ timeout: 1000 });
  }).toPass();
  await link.click();
  await expect(panelOf(page, title)).toContainText(name);
  await expectNoHorizontalScroll(page);
});

test("seating: from a table's panel somebody is seated, then moved to another table with one tap", async ({
  page,
  request,
}, testInfo) => {
  const [from, to] = [uniqueName(testInfo, "Veche"), uniqueName(testInfo, "Nouă")];
  const name = uniqueName(testInfo, "Mutat");
  const [old, next] = [await addTable(request, from, 4), await addTable(request, to, 4)];
  const { id } = await addGuest(request, name, { rsvp_status: "yes" });

  await page.goto(`/seating?table=${old}`);
  const panel = panelOf(page, from);
  await panel.getByRole("button", { name: ro("+ Seat someone here") }).click();
  await panel.getByRole("searchbox").fill(name);
  await panel.getByRole("button", { name: new RegExp(name) }).click();
  await expect.poll(() => tableOf(request, id)).toBe(old);

  await panel.getByRole("button", { name: new RegExp(name) }).click();
  await expect(seatBar(page)).toContainText(name);
  // With the keyboard, as other tests' tables may lie over this one.
  const target = page.getByRole("group", { name: ro("Room plan") }).getByRole("button", { name: new RegExp(to) });
  await target.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => tableOf(request, id)).toBe(next);
  await expect(seatBar(page)).toBeHidden();
});

test("seating: guests at two full tables swap seats, and undo puts them back", async ({ page, request }, testInfo) => {
  const full = async (label: string) => {
    const title = uniqueName(testInfo, `${label}M`);
    const table = await addTable(request, title, 2);
    const name = uniqueName(testInfo, label);
    const { id } = await addGuest(request, name, { rsvp_status: "yes", table_id: table, children_menus: ["child"] });
    return { title, table, name, id };
  };
  const [one, other] = [await full("Unu"), await full("Doi")];
  await page.goto("/seating");
  await showTables(page);
  const chipAt = async ({ title, name }: typeof one) => {
    const card = page.locator("article.seat-table").filter({ hasText: title });
    const heading = card.locator("[aria-expanded]");
    const chip = card.getByRole("button", { name: new RegExp(name) });
    if (!(await chip.isVisible())) await heading.click();
    return chip;
  };
  await (await chipAt(one)).click();
  await seatBar(page)
    .getByRole("button", { name: ro("Swap seats") })
    .click();
  await (await chipAt(other)).click();
  await expect.poll(() => tableOf(request, one.id)).toBe(other.table);
  expect(await tableOf(request, other.id)).toBe(one.table);
  await page
    .getByRole("status")
    .getByRole("button", { name: ro("Undo") })
    .click();
  await expect.poll(() => tableOf(request, one.id)).toBe(one.table);
  expect(await tableOf(request, other.id)).toBe(other.table);
});

test("seating: a guest dropped on somebody at a full table can swap seats with them", async ({
  page,
  request,
  isMobile,
}, testInfo) => {
  test.skip(isMobile, "guests are dragged with a mouse only");
  const title = uniqueName(testInfo, "Plină");
  const table = await addTable(request, title, 2);
  const [there, dragged] = [uniqueName(testInfo, "Acolo"), uniqueName(testInfo, "Adus")];
  const seated = await addGuest(request, there, { rsvp_status: "yes", table_id: table, children_menus: ["child"] });
  const { id } = await addGuest(request, dragged, { rsvp_status: "yes" });

  await page.setViewportSize({ width: 1280, height: 1600 });
  await page.goto(`/seating?table=${table}`);
  await page.getByRole("searchbox").fill(dragged);
  await page
    .getByRole("button", { name: new RegExp(dragged) })
    .first()
    .dragTo(panelOf(page, title).getByRole("button", { name: new RegExp(there) }));
  await page
    .getByRole("status")
    .getByRole("button", { name: ro("Swap seats") })
    .click();
  await expect.poll(() => tableOf(request, id)).toBe(table);
  expect(await tableOf(request, seated.id)).toBeNull();
});
