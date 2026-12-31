/** Two weddings side by side in one browser, and being taken out of one while it is open. */
import { expect, test } from "@playwright/test";

import { joinWedding, openDialog, ro, uniqueName } from "./helpers";

test("each tab keeps its own wedding, also after a reload", async ({ browser, page, request }, testInfo) => {
  const username = `e2e-file-${testInfo.project.name}-${testInfo.retry}`;
  const { id, context } = await joinWedding(browser, testInfo, request, username);
  const couples = await context.newPage();
  await couples.goto("/tasks");
  // It knows its wedding once it says what they may do there.
  // On a phone it stands in the closed menu.
  await expect(couples.getByText(ro("View only")).first()).toBeAttached();
  await expect(couples).toHaveTitle(/Gather$/);

  // Making one opens it, for the tabs that open from now on.
  const name = uniqueName(testInfo, "Nunta");
  expect((await context.request.post("/api/v1/weddings", { data: { name } })).ok()).toBeTruthy();
  const own = await context.newPage();
  await own.goto("/tasks");
  await expect(own).toHaveTitle(`${ro("To-do")} | ${name}`);
  await expect(own.getByRole("button", { name: ro("Add task") })).toBeVisible();

  // The first tab goes on in the couple's, where they only look.
  await couples.locator('a[href="/guests"]:visible').first().click();
  await expect(couples.getByRole("heading", { level: 1, name: ro("Guests") })).toBeVisible();
  await couples.reload();
  await expect(couples).not.toHaveTitle(new RegExp(name));
  await expect(couples.getByText("Maria").first()).toBeVisible();
  await expect(couples.getByRole("button", { name: ro("Add guest") })).toHaveCount(0);

  await context.close();
  await page.request.delete(`/api/v1/members/${id}`);
});

test("someone taken out while filling in a form is told so, and keeps the text", async ({
  browser,
  request,
}, testInfo) => {
  const username = `e2e-scos-${testInfo.project.name}-${testInfo.retry}`;
  const { id, context } = await joinWedding(browser, testInfo, request, username);
  expect((await request.patch(`/api/v1/members/${id}`, { data: { role: "editor" } })).ok()).toBeTruthy();
  const page = await context.newPage();
  await page.goto("/tasks");
  const form = page.getByRole("dialog", { name: ro("Add task") });
  await openDialog(page.getByRole("button", { name: ro("Add task") }), form);
  const title = form.getByLabel(ro("Task")).first();
  await title.fill("Sună la restaurant");
  expect((await request.delete(`/api/v1/members/${id}`)).ok()).toBeTruthy();
  await form.getByRole("button", { name: ro("Save details") }).click();

  const gone = page.getByRole("dialog", { name: ro("You no longer have access to {name}", { name: "Nunta" }) });
  await expect(gone).toBeVisible();
  await gone.getByRole("button", { name: ro("Stay on this page") }).click();
  await expect(gone).toBeHidden();
  await expect(title).toHaveValue("Sună la restaurant");
  await form.getByRole("button", { name: ro("Save details") }).click();
  await gone.getByRole("button", { name: ro("Go to your weddings") }).click();
  await expect(page).toHaveURL(/\/weddings$/);
  await context.close();
});
