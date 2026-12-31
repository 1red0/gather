/** The room plan: tables dragged to their place, and what else is in the room. */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { expectDownload, expectNoHorizontalScroll, ro, showPlan, showRoomTools, uniqueName } from "./helpers";

/**
 * Drags a table on the room plan a little: a new one starts with a free aisle
 * around it (0.9 m), and on a phone 10 px is already over half a metre. Any
 * further and it can land under another test's table, where a tap can't reach it.
 * Mostly down: a new one may stand by the left wall, and less than 6 px down it
 * would catch on its own row again.
 */
async function dragALittle(page: Page, table: Locator) {
  // Clear of the bars at the top and bottom of a phone.
  await table.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const box = (await table.boundingBox())!;
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (let step = 1; step <= 5; step++) await page.mouse.move(start.x - step * 1.2, start.y + step * 1.6);
  await page.mouse.up();
}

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
  await showPlan(page);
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
  await showRoomTools(page);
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

  // On a phone the panel lies over the page's buttons.
  await page
    .getByRole("region", { name: label })
    .getByRole("button", { name: ro("Close") })
    .click();
  await expectDownload(page, () => page.getByRole("button", { name: ro("Export PDF") }).click(), "pdf");

  // Removed again, from its panel.
  await plan.getByRole("button", { name: new RegExp(label) }).click();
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
  await showPlan(page);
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

test("room plan: moving one table on an older screen leaves the plan someone else made", async ({
  page,
  request,
}, testInfo) => {
  const add = async (label: string) => {
    const name = uniqueName(testInfo, label);
    const created = await request.post("/api/v1/tables", { data: { table_type: "guests", capacity: 8, name } });
    expect(created.ok(), await created.text()).toBeTruthy();
    return { name, id: ((await created.json()) as { id: number }).id };
  };
  const moved = await add("Old");
  const placed = await add("New");
  const spotOf = async (id: number) => {
    const { plan_x, plan_y } = (await (await request.get(`/api/v1/tables/${id}`)).json()) as Record<string, number>;
    return { plan_x, plan_y };
  };
  await page.goto("/seating");
  await showPlan(page);
  const table = page
    .getByRole("group", { name: ro("Room plan") })
    .getByRole("button", { name: new RegExp(`· ${moved.name},`) });
  await expect(table).toBeVisible();

  // Meanwhile the other table is placed on another screen.
  const spot = { id: placed.id, x: 5.5, y: 6.5 };
  expect((await request.put("/api/v1/room/tables", { data: { tables: [spot] } })).ok()).toBeTruthy();

  await dragALittle(page, table);
  await expect(page.getByRole("status").filter({ hasText: moved.name })).toBeVisible();
  await expect.poll(async () => (await spotOf(moved.id)).plan_x).not.toBeNull();
  expect(await spotOf(placed.id)).toEqual({ plan_x: 5.5, plan_y: 6.5 });
});
