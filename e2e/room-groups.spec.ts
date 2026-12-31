/** Several tables on the room plan: picked, moved and put in line together. */
import { expect, test, type APIRequestContext, type TestInfo } from "@playwright/test";
import { ro, showPlan, showRoomTools, uniqueName } from "./helpers";

interface Spot {
  x: number;
  y: number;
}

async function placedTable(request: APIRequestContext, name: string, spot: Spot) {
  const created = await request.post("/api/v1/tables", { data: { table_type: "guests", capacity: 2, name } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id } = (await created.json()) as { id: number };
  const placed = await request.put("/api/v1/room/tables", { data: { tables: [{ id, ...spot }] } });
  expect(placed.ok(), await placed.text()).toBeTruthy();
  return id;
}

/** Two tables of this test's own, and where they are saved. */
async function twoTables(request: APIRequestContext, testInfo: TestInfo, spots: [Spot, Spot]) {
  const names = [uniqueName(testInfo, "Left"), uniqueName(testInfo, "Right")] as const;
  const ids = [await placedTable(request, names[0], spots[0]), await placedTable(request, names[1], spots[1])];
  const saved = () =>
    Promise.all(
      ids.map(async (id) => {
        const row = (await (await request.get(`/api/v1/tables/${id}`)).json()) as { plan_x: number; plan_y: number };
        return { x: row.plan_x, y: row.plan_y };
      }),
    );
  // Other tests need their places on the plan.
  const clear = async () => {
    for (const id of ids) await request.delete(`/api/v1/tables/${id}`);
  };
  return { names, saved, clear };
}

test("room plan: tables picked one by one move and line up together", async ({ page, request }, testInfo) => {
  const { names, saved, clear } = await twoTables(request, testInfo, [
    { x: 4, y: 7 },
    { x: 8, y: 8 },
  ]);
  await page.goto("/seating");
  await showPlan(page);
  const onPlan = (name: string) => page.locator(".room-svg").getByRole("button", { name: new RegExp(`· ${name},`) });
  await showRoomTools(page);
  const picking = page.getByRole("button", { name: ro("Pick several") });
  await picking.click();
  await expect(picking).toHaveAttribute("aria-pressed", "true");
  for (const name of names) {
    await onPlan(name).focus();
    await page.keyboard.press("Enter");
    await expect(onPlan(name)).toHaveAttribute("aria-pressed", "true");
  }
  const panel = page.locator(".room-panel");
  await expect(panel).toContainText("2 mese alese");

  // The arrows move both, as one change.
  await page.keyboard.press("Shift+ArrowUp");
  await expect.poll(saved).toEqual([
    { x: 4, y: 6 },
    { x: 8, y: 7 },
  ]);
  await panel.getByRole("button", { name: ro("In a row") }).click();
  await expect.poll(saved).toEqual([
    { x: 4, y: 6.5 },
    { x: 8, y: 6.5 },
  ]);
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  await expect.poll(saved).toEqual([
    { x: 4, y: 7 },
    { x: 8, y: 8 },
  ]);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(picking).toHaveAttribute("aria-pressed", "false");
  await clear();
});

test("room plan: a box drawn with Shift picks tables, and one that is dragged takes the others along", async ({
  page,
  request,
  isMobile,
}, testInfo) => {
  test.skip(isMobile, "a phone has no Shift key");
  const { names, saved, clear } = await twoTables(request, testInfo, [
    { x: 14, y: 4 },
    { x: 17, y: 4 },
  ]);
  await page.goto("/seating");
  await showPlan(page);
  const plan = page.locator(".room-svg");
  const middleOf = async (name: string) => {
    const box = (await plan.getByRole("button", { name: new RegExp(`· ${name},`) }).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width };
  };
  await plan.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const [left, right] = [await middleOf(names[0]), await middleOf(names[1])];

  // From the floor between and under them, to both.
  await page.keyboard.down("Shift");
  await page.mouse.move(left.x - left.width * 0.8, left.y + left.width * 0.8);
  await page.mouse.down();
  await page.mouse.move(right.x, right.y, { steps: 5 });
  await expect(page.locator(".room-pick-box")).toBeVisible();
  await page.mouse.up();
  await page.keyboard.up("Shift");
  const isPicked = (name: string) => plan.getByRole("button", { name: new RegExp(`· ${name},`), pressed: true });
  for (const name of names) await expect(isPicked(name)).toBeVisible();

  await page.mouse.move(left.x, left.y);
  await page.mouse.down();
  await page.mouse.move(left.x + 12, left.y + 25, { steps: 5 });
  await expect(page.locator(".room-gap-size").first()).toBeVisible();
  await page.mouse.up();
  await expect.poll(async () => (await saved())[0]?.y).toBeGreaterThan(4);
  const [first, second] = await saved();
  expect(second!.y).toBe(first!.y);
  expect(second!.x - first!.x).toBeCloseTo(3);
  await clear();
});
