/** Choosing a layout for the tables from its preview, and the lock that keeps a table where it is. */
import { expect, test, type APIRequestContext, type Locator, type Page, type TestInfo } from "@playwright/test";
import { openDialog, ro, showTables, uniqueName } from "./helpers";

interface Row {
  plan_x: number;
  plan_y: number;
  plan_locked: boolean;
}

async function placedTable(request: APIRequestContext, testInfo: TestInfo) {
  const name = uniqueName(testInfo, "Layout");
  const created = await request.post("/api/v1/tables", { data: { table_type: "guests", capacity: 2, name } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id, table_number } = (await created.json()) as { id: number; table_number: number };
  const placed = await request.put("/api/v1/room/tables", { data: { tables: [{ id, x: 1.07, y: 12.93 }] } });
  expect(placed.ok(), await placed.text()).toBeTruthy();
  const saved = async () => (await (await request.get(`/api/v1/tables/${id}`)).json()) as Row;
  return { name, table_number, saved };
}

async function openPlan(page: Page, name: string) {
  await page.goto("/seating");
  await showTables(page);
  await page.getByRole("radio", { name: ro("Room plan") }).click();
  const table = page
    .getByRole("group", { name: ro("Room plan") })
    .getByRole("button", { name: new RegExp(`· ${name},`) });
  await expect(table).toBeVisible();
  return table;
}

/** The choice of a layout: a window on a computer, under the plan itself on a phone. */
const chooser = (page: Page) => {
  const name = { name: ro("Preset layouts"), exact: true };
  return page.getByRole("dialog", name).or(page.getByRole("region", name));
};

async function pickTables(choices: Locator) {
  const menu = choices.getByRole("combobox");
  if (await menu.isVisible()) await menu.selectOption("picked");
  else await choices.getByRole("radio", { name: ro("The tables I pick") }).check();
}

test("room plan: nothing moves until a layout is kept, and Undo puts it back", async ({ page, request }, testInfo) => {
  const { name, table_number, saved } = await placedTable(request, testInfo);
  await openPlan(page, name);
  const dialog = chooser(page);
  const open = page.getByRole("button", { name: ro("Preset layouts") });
  /** Only this test's table: the others belong to other tests. */
  const pickMine = async () => {
    await openDialog(open, dialog);
    await pickTables(dialog);
    await dialog.getByRole("checkbox", { name: ro("Table {id}", { id: table_number }), exact: true }).check();
    await dialog.getByText(ro("Straight rows")).click();
  };
  await pickMine();
  await dialog.getByRole("button", { name: ro("Cancel") }).click();
  await expect(dialog).toBeHidden();
  expect(await saved()).toMatchObject({ plan_x: 1.07, plan_y: 12.93 });

  await pickMine();
  await dialog.getByRole("button", { name: ro("Keep this layout") }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await saved()).plan_x).not.toBe(1.07);
  await page.getByRole("button", { name: ro("Undo") }).click();
  await expect.poll(saved).toMatchObject({ plan_x: 1.07, plan_y: 12.93 });
});

test("room plan: a locked table can't be moved or arranged until it is unlocked", async ({
  page,
  request,
}, testInfo) => {
  const { name, table_number, saved } = await placedTable(request, testInfo);
  const table = await openPlan(page, name);
  await table.focus();
  await page.keyboard.press("Enter");
  const panel = page.getByRole("region", { name: new RegExp(name) });
  await panel.getByRole("button", { name: ro("Lock"), exact: true }).click();
  await expect.poll(async () => (await saved()).plan_locked).toBe(true);
  await expect(table).toHaveAccessibleName(new RegExp(ro("locked")));

  // Neither the arrows nor the layouts move it.
  const at = await table.getAttribute("transform");
  await table.focus();
  await page.keyboard.press("Shift+ArrowUp");
  await expect(table).toHaveAttribute("transform", String(at));
  const dialog = chooser(page);
  await openDialog(page.getByRole("button", { name: ro("Preset layouts") }), dialog);
  await pickTables(dialog);
  await expect(dialog.getByRole("checkbox", { name: ro("Table {id}", { id: table_number }), exact: true })).toHaveCount(
    0,
  );
  await dialog.getByRole("button", { name: ro("Cancel") }).click();
  await expect(dialog).toBeHidden();
});

test("room plan: every layout can be seen whole and big, on a phone too", async ({ page, request }, testInfo) => {
  const { name } = await placedTable(request, testInfo);
  await openPlan(page, name);
  const choices = chooser(page);
  await openDialog(page.getByRole("button", { name: ro("Preset layouts") }), choices);
  const picture = page.locator(".arrange-room:not(.is-small)");
  for (const pattern of [ro("Straight rows"), ro("Staggered")]) {
    await choices.getByText(pattern).click();
    await expect(choices.getByRole("radio", { name: pattern })).toBeChecked();
    await expect(picture).toBeInViewport({ ratio: 0.75 });
    const { width, height } = (await picture.boundingBox()) ?? { width: 0, height: 0 };
    expect(Math.min(width, height)).toBeGreaterThan(200);
  }
  await page.keyboard.press("Escape");
  await expect(choices).toBeHidden();
  await expect(page.getByRole("group", { name: ro("Room plan") })).toBeVisible();
});
