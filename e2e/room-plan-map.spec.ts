/** The room plan like a map: the whole screen, dragging its floor, zooming at the pointer, and coming back to it. */
import { expect, test, type APIRequestContext, type Page, type TestInfo } from "@playwright/test";
import { expectNoHorizontalScroll, ro, showPlan, uniqueName } from "./helpers";

async function placedTable(request: APIRequestContext, testInfo: TestInfo, spot: { x: number; y: number }) {
  const name = uniqueName(testInfo, "Hartă");
  const created = await request.post("/api/v1/tables", { data: { table_type: "guests", capacity: 4, name } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id } = (await created.json()) as { id: number };
  expect((await request.put("/api/v1/room/tables", { data: { tables: [{ id, ...spot }] } })).ok()).toBeTruthy();
  return name;
}

const canvasOf = (page: Page) => page.locator(".room-canvas");
const scrollOf = (page: Page) => canvasOf(page).evaluate(({ scrollLeft: x, scrollTop: y }) => ({ x, y }));
const level = (page: Page) => page.getByRole("button", { name: ro("Fit the room") });

test("room plan: it fills the screen, and Escape or Back brings the page back", async ({ page, request }, testInfo) => {
  const name = await placedTable(request, testInfo, { x: 4, y: 10 });
  await page.goto("/seating");
  const plan = await showPlan(page);
  await page.getByRole("button", { name: ro("Full screen") }).click();
  const leave = page.getByRole("button", { name: ro("Leave full screen") });
  await expect(leave).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeHidden();
  await expectNoHorizontalScroll(page);

  // With the keyboard, as other tests' tables may lie over this one.
  await plan.getByRole("button", { name: new RegExp(`· ${name},`) }).focus();
  await page.keyboard.press("Enter");
  const panel = page.getByRole("region", { name: new RegExp(name) });
  await expect(panel).toBeVisible();
  // The panel is beside or under the plan, never over it.
  const [beside, map] = [(await panel.boundingBox())!, (await canvasOf(page).boundingBox())!];
  expect(beside.x >= map.x + map.width || beside.y >= map.y + map.height).toBe(true);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(leave).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(leave).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await page.getByRole("button", { name: ro("Full screen") }).click();
  await expect(leave).toBeVisible();
  await page.goBack();
  await expect(leave).toBeHidden();
  await expect(plan).toBeVisible();
});

test("room plan: the page opens again on the plan, at the same zoom and place", async ({ page, request }, testInfo) => {
  await placedTable(request, testInfo, { x: 9, y: 12 });
  await page.goto("/seating");
  const plan = await showPlan(page);
  await page.getByRole("button", { name: ro("Zoom in") }).click();
  await page.getByRole("button", { name: ro("Zoom in") }).click();
  const zoom = (await level(page).textContent())!;
  await canvasOf(page).evaluate((box) => box.scrollBy(60, 40));
  const spot = () =>
    page.evaluate(() => (JSON.parse(localStorage.getItem("gather.tablesView")!) as { spot?: { x: number } }).spot?.x);
  await page.waitForTimeout(400);
  const left = (await spot())!;
  await page.reload();
  await expect(plan).toBeVisible();
  await expect(level(page)).toHaveText(zoom);
  await page.waitForTimeout(400);
  expect(Math.abs((await spot())! - left)).toBeLessThan(0.5);
});

test("room plan: a mouse drags the floor, zooms where it points, and takes a table past the edge", async ({
  page,
  request,
  isMobile,
}, testInfo) => {
  test.skip(isMobile, "for a mouse");
  const name = await placedTable(request, testInfo, { x: 10, y: 7 });
  await page.goto("/seating");
  const plan = await showPlan(page);
  const table = plan.getByRole("button", { name: new RegExp(`· ${name},`) });
  await table.scrollIntoViewIfNeeded();
  const middleOf = async () => {
    const { x, y, width, height } = (await table.boundingBox())!;
    return { x: x + width / 2, y: y + height / 2 };
  };
  const before = await middleOf();
  await page.mouse.move(before.x, before.y);
  await page.keyboard.down("Control");
  for (let notch = 0; notch < 4; notch++) await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");
  await expect(level(page)).not.toHaveText("100%");
  const after = await middleOf();
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(6);

  // The floor's edge outside the walls is always free of tables.
  const start = await scrollOf(page);
  const box = (await canvasOf(page).boundingBox())!;
  await canvasOf(page).evaluate((area) => area.scrollTo(area.scrollLeft, 0));
  await page.mouse.move(box.x + box.width / 2, box.y + 4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 90, box.y + 4, { steps: 5 });
  await page.mouse.up();
  expect((await scrollOf(page)).x).toBeGreaterThan(start.x + 60);

  // The arrow keys take the plan along, too.
  await table.focus();
  await page.keyboard.press("Space");
  for (let step = 0; step < 8; step++) await page.keyboard.press("Shift+ArrowRight");
  await expect(table).toHaveAttribute("transform", /translate\(1[78]/);
  const [moved, seen] = [await middleOf(), (await canvasOf(page).boundingBox())!];
  expect(moved.x).toBeLessThan(seen.x + seen.width);
  await page.keyboard.press("Escape");
});
