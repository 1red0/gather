/** What is typed isn't lost or saved twice: a bad connection, and the phone's Back. */
import { expect, type Page, test } from "@playwright/test";

import { addGuest, openDialog, ro, uniqueName } from "./helpers";

async function openGuestForm(page: Page) {
  const dialog = page.getByRole("dialog", { name: ro("Add guest") });
  await openDialog(page.getByRole("button", { name: ro("Add guest") }), dialog);
  return dialog;
}

test("a guest whose answer got lost is added once", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Pierdut");
  let lost = 0;
  await page.route("**/api/v1/guests", async (route) => {
    if (route.request().method() !== "POST" || lost > 0) return route.fallback();
    lost++;
    await route.fetch();
    return route.abort("connectionreset");
  });
  await page.goto("/guests");
  const dialog = await openGuestForm(page);
  await dialog.getByLabel(ro("Full name")).fill(name);
  await dialog.getByLabel(ro("Guest type")).selectOption("friend");
  await dialog.getByLabel(ro("Side")).selectOption("groom");
  await dialog
    .getByRole("radiogroup", { name: ro("Menu") })
    .getByLabel(ro("Standard"))
    .check();
  const save = dialog.getByRole("button", { name: ro("Save details"), exact: true });
  await save.click();
  await expect(dialog.getByText(ro("Could not save these details."))).toBeVisible();
  await save.click();
  await expect(dialog).toBeHidden();

  const guests = (await (await request.get("/api/v1/guests?limit=1000")).json()) as Array<{ name: string }>;
  expect(guests.filter((guest) => guest.name === name)).toHaveLength(1);
});

test("Back closes a form instead of leaving the page, and asks once something is typed", async ({ page }) => {
  await page.goto("/dashboard");
  await page.goto("/guests");
  const dialog = await openGuestForm(page);
  await page.goBack();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/guests$/);

  await openGuestForm(page);
  const name = dialog.getByLabel(ro("Full name"));
  await name.fill("Cineva Test");
  await page.goBack();
  await expect(dialog.getByRole("button", { name: ro("Keep editing") })).toBeVisible();
  await expect(name).toHaveValue("Cineva Test");
  await dialog.getByRole("button", { name: ro("Discard") }).click();
  await expect(dialog).toBeHidden();

  // The form left nothing behind: Back is about the page again.
  await expect.poll(() => page.evaluate(() => (window.history.state as { popups?: number }).popups ?? 0)).toBe(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("leaving the invitation asks about the words typed for the invitation", async ({ page }) => {
  await page.goto("/dashboard");
  await page.goto("/invitation");
  const names = page.getByLabel(ro("Your names"));
  await names.fill("Ana & Constantin");
  const asked: string[] = [];
  let leave = false;
  page.on("dialog", (dialog) => {
    asked.push(dialog.message());
    return leave ? dialog.accept() : dialog.dismiss();
  });
  await page.locator('a[href="/dashboard"]:visible').first().click();
  await expect.poll(() => asked).toEqual([ro("Leave without saving your changes?")]);
  await page.goBack();
  await expect.poll(() => asked).toHaveLength(2);
  await expect(page).toHaveURL(/\/invitation$/);
  await expect(names).toHaveValue("Ana & Constantin");
  leave = true;
  await page.goBack();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("what is typed in the search before the page is ready is searched, not wiped", async ({
  page,
  request,
}, testInfo) => {
  const name = uniqueName(testInfo, "Zoe");
  await addGuest(request, name);
  await page.route("**/*.js*", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });
  await page.goto("/guests", { waitUntil: "commit" });
  await page.getByRole("searchbox").fill(name);
  await expect(page.getByRole("button", { name: ro("Clear search") })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: name })).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveValue(name);
});
