/** A wedding with nobody on its list yet: the room and the tables come first. */
import { expect, test } from "@playwright/test";
import { expectNoHorizontalScroll, joinWedding, openDialog, ro, showRoomTools, showTables } from "./helpers";

test("seating: the room and many tables, before any guest", async ({ page, browser }, testInfo) => {
  const username = `e2e-sala-${testInfo.project.name}-${testInfo.retry}`;
  const { context } = await joinWedding(browser, testInfo, page.request, username);
  const own = await context.newPage();
  await own.goto("/dashboard");
  const made = await own.request.post("/api/v1/weddings", { data: { name: username } });
  expect(made.ok(), await made.text()).toBe(true);
  for (const { id } of (await (await own.request.get("/api/v1/tables")).json()) as Array<{ id: number }>)
    expect((await own.request.delete(`/api/v1/tables/${id}`)).ok()).toBe(true);

  // Nobody is invited: a phone opens on the tables, a computer says so beside them.
  await own.goto("/seating");
  await expect(own.getByRole("heading", { name: ro("No tables yet") })).toBeVisible();
  await expect(own.locator(".unseated-panel")).toContainText(ro("No guests yet."));
  await expectNoHorizontalScroll(own);

  await own.getByRole("button", { name: ro("Draw the room") }).click();
  const plan = own.getByRole("group", { name: ro("Room plan") });
  await expect(plan).toBeVisible();
  await showRoomTools(own);
  await own.getByRole("button", { name: ro("Room size") }).click();
  const size = own.locator(".room-size-form");
  await size.locator("input").first().fill("24");
  await size.getByRole("button", { name: ro("Save") }).click();
  await expect(own.locator(".room-status")).toContainText("24");
  await own.getByLabel(ro("Add to the room")).selectOption("dance_floor");
  await expect(plan.locator(".room-feature")).toHaveCount(1);
  await expect(own.locator(".room-panel")).toBeVisible();
  await own
    .locator(".room-panel")
    .getByRole("button", { name: ro("Close") })
    .first()
    .click();

  const dialog = own.getByRole("dialog", { name: ro("Add several tables") });
  await openDialog(own.getByRole("button", { name: ro("Several tables") }), dialog);
  await dialog.getByLabel(ro("How many tables")).fill("12");
  await expect(dialog.getByRole("status")).toHaveText("Loc pentru 120 de persoane.");
  await expectNoHorizontalScroll(own);
  await dialog.getByRole("button", { name: ro("Add the tables") }).click();
  await expect(own.getByText("12 mese adăugate.")).toBeVisible();
  await expect(plan.locator(".room-table")).toHaveCount(12);

  // One more is shown where it stands.
  const form = own.getByRole("dialog");
  await openDialog(own.getByRole("button", { name: ro("Add table"), exact: true }), form);
  await form.getByLabel(ro("Optional name")).fill("Colegii");
  await form.getByRole("button", { name: ro("Save details") }).click();
  await expect(own.locator(".room-panel")).toContainText("Colegii");

  await showTables(own);
  await context.close();
});
