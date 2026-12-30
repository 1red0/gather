/** Seating one guest after another: the bar that asks for a table stays in reach, and a drop on the plan counts. */
import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { addGuest, expectNoHorizontalScroll, ro, uniqueName } from "./helpers";

const seatBar = (page: Page) => page.getByRole("region", { name: ro("Seat the selected guest") });
const chip = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(name) }).first();

async function addTable(request: APIRequestContext, name: string) {
  const created = await request.post("/api/v1/tables", { data: { table_type: "guests", capacity: 8, name } });
  expect(created.ok(), await created.text()).toBeTruthy();
  return ((await created.json()) as { id: number }).id;
}

const covers = async (one: Locator, other: Locator) => {
  const [a, b] = [(await one.boundingBox())!, (await other.boundingBox())!];
  return a.y < b.y + b.height && b.y < a.y + a.height && a.x < b.x + b.width && b.x < a.x + a.width;
};

test("seating: the message about the last guest doesn't cover the bar for the next one", async ({
  page,
  request,
}, testInfo) => {
  const table = await addTable(request, uniqueName(testInfo, "Bara"));
  const first = uniqueName(testInfo, "Întâi");
  // A name without a space, as long as names get, stays inside the page.
  const second = uniqueName(testInfo, `Apoi${"w".repeat(70)}`);
  for (const name of [first, second]) await addGuest(request, name, { rsvp_status: "yes" });

  await page.goto("/seating");
  await chip(page, first).click();
  await seatBar(page).getByRole("combobox").selectOption(String(table));
  await seatBar(page)
    .getByRole("button", { name: ro("Seat"), exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText(first);
  await chip(page, second).click();
  await expect(seatBar(page)).toBeVisible();
  await expect(page.getByRole("status")).toContainText(first);
  expect(await covers(page.getByRole("status"), seatBar(page))).toBe(false);
  await expectNoHorizontalScroll(page);
});

test("seating: a guest dropped on a table of the room plan sits there", async ({
  page,
  request,
  isMobile,
}, testInfo) => {
  test.skip(isMobile, "guests are dragged with a mouse only");
  const name = uniqueName(testInfo, "Tras");
  const title = uniqueName(testInfo, "Țintă");
  const table = await addTable(request, title);
  const guest = await addGuest(request, name, { rsvp_status: "yes" });

  // Tall enough for the whole plan: a table below the window's edge can't be dropped on.
  await page.setViewportSize({ width: 1280, height: 1600 });
  await page.goto("/seating");
  await page.getByRole("radio", { name: ro("Room plan") }).click();
  const target = page.getByRole("group", { name: ro("Room plan") }).getByRole("button", { name: new RegExp(title) });
  await page.getByRole("searchbox").fill(name);
  await chip(page, name).hover();
  await page.mouse.down();
  const place = (await target.boundingBox())!;
  // Held over the table and moved a little, as a hand does.
  for (let step = 0; step < 6; step++)
    await page.mouse.move(place.x + place.width / 2 + step, place.y + place.height / 2);
  expect(await target.boundingBox()).toMatchObject({ x: expect.closeTo(place.x, 0), y: expect.closeTo(place.y, 0) });
  await page.mouse.up();
  await expect
    .poll(
      async () => ((await (await request.get(`/api/v1/guests/${guest.id}`)).json()) as { table_id: number }).table_id,
    )
    .toBe(table);
});
