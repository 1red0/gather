/** More of the same on the room plan, at exact places. */
import { expect, test } from "@playwright/test";
import { ro, showPlan, showRoomTools, uniqueName } from "./helpers";

test("room plan: a pillar is put at an exact place and duplicated", async ({ page }) => {
  await page.goto("/seating");
  await showPlan(page);
  const pillars = page.locator(".room-svg .kind-round_pillar");
  const before = await pillars.count();
  await showRoomTools(page);
  await page.getByLabel(ro("Add to the room")).selectOption("round_pillar");
  const panel = page.locator(".room-panel");
  await expect(panel).toContainText("Ø 0,5 m");

  // A comma or a point, and never out of the room.
  const [left, top] = [panel.getByLabel(ro("From the left (m)")), panel.getByLabel(ro("From the top (m)"))];
  // On a phone they open with a tap.
  await panel.locator(".room-place").evaluate((place: HTMLDetailsElement) => (place.open = true));
  await left.fill("1,25");
  await left.press("Enter");
  await expect(left).toHaveValue("1,25");
  await top.fill("0.1");
  await top.press("Tab");
  await expect(top).toHaveValue("0,25");
  await expect(page.locator(".room-svg .kind-round_pillar.is-selected")).toHaveAttribute(
    "transform",
    "translate(1.25 0.25)",
  );

  // Both copies are taken back with the pillar, so the plan is left as it was.
  await panel.getByRole("button", { name: ro("Duplicate") }).click();
  await expect(pillars).toHaveCount(before + 2);
  await expect(left).not.toHaveValue("1,25");
  await panel.focus();
  await page.keyboard.press("Control+d");
  await expect(pillars).toHaveCount(before + 3);
  const back = page.getByRole("button", { name: ro("Undo the last change") });
  for (let step = 0; step < 5; step++) await back.click();
  await expect(pillars).toHaveCount(before);
});

test("room plan: a duplicated table has as many seats, and nobody at it", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Twin");
  const created = await request.post("/api/v1/tables", { data: { table_type: "guests", capacity: 7, name } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id } = (await created.json()) as { id: number };
  await page.goto(`/seating?table=${id}`);
  const panel = page.locator(".room-panel");
  await expect(panel).toContainText(name);
  await panel.getByRole("button", { name: ro("Duplicate") }).click();
  await expect(panel).not.toContainText(name);
  await expect(panel).toContainText("0 din 7 locuri ocupate");
  await panel.focus();
  await page.keyboard.press("Control+z");
  await expect(panel).toBeHidden();
  // Other tests need its place on the plan.
  await request.delete(`/api/v1/tables/${id}`);
});
