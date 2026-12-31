/** Moving things on the room plan: with the keyboard, with a finger, and faster than the server answers. */
import { expect, test, type APIRequestContext, type Locator, type Page, type TestInfo } from "@playwright/test";
import { ro, showPlan, uniqueName } from "./helpers";

/** A table that stands at this spot, and how to read where it is saved. */
async function placedTable(request: APIRequestContext, testInfo: TestInfo, spot: { x: number; y: number }) {
  const name = uniqueName(testInfo, "Move");
  const created = await request.post("/api/v1/tables", { data: { table_type: "guests", capacity: 4, name } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id } = (await created.json()) as { id: number };
  const placed = await request.put("/api/v1/room/tables", { data: { tables: [{ id, ...spot }] } });
  expect(placed.ok(), await placed.text()).toBeTruthy();
  const saved = async () => {
    const row = (await (await request.get(`/api/v1/tables/${id}`)).json()) as { plan_x: number; plan_y: number };
    return { x: row.plan_x, y: row.plan_y };
  };
  return { id, name, saved };
}

async function openPlan(page: Page) {
  await page.goto("/seating");
  await showPlan(page);
  const plan = page.getByRole("group", { name: ro("Room plan") });
  await expect(plan).toBeVisible();
  return { plan, onPlan: (name: string) => plan.getByRole("button", { name: new RegExp(`· ${name},`) }) };
}

test("room plan: a table is picked up, moved and put down with the keyboard", async ({ page, request }, testInfo) => {
  const { name, saved } = await placedTable(request, testInfo, { x: 6, y: 6 });
  const { onPlan } = await openPlan(page);
  const table = onPlan(name);
  await table.focus();

  // Put back with Escape: nothing is saved.
  await page.keyboard.press("Space");
  await page.keyboard.press("Shift+ArrowRight");
  await expect(table).toHaveAttribute("transform", "translate(7 6)");
  await page.keyboard.press("Escape");
  await expect(table).toHaveAttribute("transform", "translate(6 6)");

  await page.keyboard.press("Space");
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await expect.poll(saved).toEqual({ x: 7, y: 6.1 });

  // Its panel takes the keyboard, and gives it back.
  await page.keyboard.press("Enter");
  await expect(page.getByRole("region", { name: new RegExp(name) })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(table).toBeFocused();
});

test("room plan: two quick moves end where the second one put the table, though the first is slow", async ({
  page,
  request,
}, testInfo) => {
  const { id, name, saved } = await placedTable(request, testInfo, { x: 6, y: 6 });
  const { onPlan } = await openPlan(page);
  const table = onPlan(name);
  let first = true;
  await page.route("**/api/v1/room/tables", async (route) => {
    const isMine = (route.request().postDataJSON() as { tables: Array<{ id: number }> }).tables[0]?.id === id;
    if (first && isMine) {
      first = false;
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return route.abort();
    }
    return route.continue();
  });
  await table.focus();
  for (const key of ["Space", "Shift+ArrowRight", "Space", "Space", "Shift+ArrowDown", "Space"])
    await page.keyboard.press(key);
  await expect(table).toHaveAttribute("transform", "translate(7 7)");
  // The first one fails: it says which table it was, and the newer move stays.
  await expect(
    page.getByRole("status").filter({ hasText: ro("{item}: the change could not be saved.").slice(8) }),
  ).toContainText(name);
  await expect.poll(saved).toEqual({ x: 7, y: 7 });
  await expect(table).toHaveAttribute("transform", "translate(7 7)");
});

test("room plan: many moves are taken back one by one, and done again", async ({ page, request }, testInfo) => {
  const { name, saved } = await placedTable(request, testInfo, { x: 6, y: 6 });
  const { onPlan } = await openPlan(page);
  const [back, again] = ["Undo the last change", "Do it again"].map((label) =>
    page.getByRole("button", { name: ro(label), exact: true }),
  ) as [Locator, Locator];
  await expect(back).toHaveAttribute("aria-disabled", "true");
  await onPlan(name).focus();
  for (const key of ["ArrowRight", "ArrowDown", "ArrowRight"])
    for (const press of ["Space", `Shift+${key}`, "Space"]) await page.keyboard.press(press);

  // Pressed before the last move is even saved, it takes that one back.
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  await expect.poll(saved).toEqual({ x: 7, y: 6 });
  await expect(onPlan(name)).toHaveAttribute("transform", "translate(7 6)");
  await back.click();
  await expect.poll(saved).toEqual({ x: 6, y: 6 });
  await expect(back).toHaveAttribute("aria-disabled", "true");

  await again.click();
  await expect.poll(saved).toEqual({ x: 7, y: 6 });
  await page.keyboard.press("Control+y");
  await expect.poll(saved).toEqual({ x: 7, y: 7 });
  await page.keyboard.press("Control+Shift+z");
  await expect.poll(saved).toEqual({ x: 8, y: 7 });
  await expect(again).toHaveAttribute("aria-disabled", "true");
});

test("room plan: Escape puts back what the mouse is dragging", async ({ page, request, isMobile }, testInfo) => {
  test.skip(isMobile, "a phone has no Escape");
  const { name, saved } = await placedTable(request, testInfo, { x: 9, y: 6 });
  const { onPlan } = await openPlan(page);
  const table = onPlan(name);
  await table.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const box = (await table.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2, { steps: 4 });
  await expect(table).not.toHaveAttribute("transform", "translate(9 6)");
  await page.keyboard.press("Escape");
  await expect(table).toHaveAttribute("transform", "translate(9 6)");
  await page.mouse.up();
  expect(await saved()).toEqual({ x: 9, y: 6 });
});

test.describe("with a finger", () => {
  test.use({ hasTouch: true });

  test("room plan: a finger lifts a table after a short hold; before that the page scrolls", async ({
    page,
    request,
    browserName,
    isMobile,
  }, testInfo) => {
    test.skip(browserName !== "chromium", "Only Chromium can be sent real touches.");
    // Not where the same test on the other screen puts its table.
    const x = isMobile ? 12 : 15;
    const { name, saved } = await placedTable(request, testInfo, { x, y: 10 });
    const { onPlan } = await openPlan(page);
    const table = onPlan(name);
    const middle = async () => {
      await table.evaluate((element) => element.scrollIntoView({ block: "center", inline: "center" }));
      const box = (await table.boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    let from = await middle();
    const touch = await page.context().newCDPSession(page);
    const send = (type: "touchStart" | "touchMove" | "touchEnd", points: Array<{ x: number; y: number }>) =>
      touch.send("Input.dispatchTouchEvent", { type, touchPoints: points });
    const swipe = async (hold: number) => {
      await send("touchStart", [from]);
      await page.waitForTimeout(hold);
      for (let step = 1; step <= 6; step++) await send("touchMove", [{ x: from.x + step * 5, y: from.y }]);
      await send("touchEnd", []);
    };

    await swipe(0);
    expect(await saved()).toEqual({ x, y: 10 });
    await expect(table).toHaveAttribute("transform", `translate(${x} 10)`);

    // The finger moved the zoomed plan instead. A touch that comes while that still glides only scrolls on.
    await page.waitForTimeout(500);
    from = await middle();
    await swipe(400);
    await expect.poll(async () => (await saved()).x).toBeGreaterThan(x);
    expect((await saved()).y).toBe(10);

    // Two fingers zoom the plan.
    const level = page.getByRole("button", { name: ro("Fit the room") });
    const before = (await level.textContent())!;
    await send("touchStart", [from, { x: from.x + 40, y: from.y }]);
    for (const apart of [60, 80, 100]) await send("touchMove", [from, { x: from.x + apart, y: from.y }]);
    await send("touchEnd", []);
    await expect(level).not.toHaveText(before);
  });
});
