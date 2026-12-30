/** Adding many guests one after another, and finding the new one in the list. */
import { expect, test, type Page } from "@playwright/test";
import { addGuest, expectNoHorizontalScroll, openDialog, ro, uniqueName } from "./helpers";

async function openForm(page: Page) {
  await page.goto("/guests");
  const dialog = page.getByRole("dialog", { name: ro("Add guest") });
  await openDialog(page.getByRole("button", { name: ro("Add guest") }), dialog);
  return dialog;
}

test("the form stays open for the next guest, with the same type and side", async ({ page, request }, testInfo) => {
  const names = [uniqueName(testInfo, "Floarea"), uniqueName(testInfo, "Traian")];
  const dialog = await openForm(page);
  await dialog.getByLabel(ro("Guest type")).selectOption("family");
  await dialog.getByLabel(ro("Side")).selectOption("groom");
  const name = dialog.getByLabel(ro("Full name"));
  await name.fill(names[0]!);
  await dialog.getByRole("button", { name: ro("Save and add another") }).click();
  await expect(dialog.getByText(ro("Added to the list: {name}. Who is next?", { name: names[0]! }))).toBeVisible();
  await expect(name).toHaveValue("");
  await expect(name).toBeFocused();
  await expectNoHorizontalScroll(page);

  await name.fill(names[1]!);
  await dialog.getByRole("button", { name: ro("Save details"), exact: true }).click();
  await expect(dialog).toBeHidden();
  const guests = (await (await request.get("/api/v1/guests?limit=1000")).json()) as Array<Record<string, unknown>>;
  for (const added of names)
    expect(guests.filter((guest) => guest.name === added)).toMatchObject([
      { guest_type: "family", guest_side: "groom", menu_type: "standard" },
    ]);

  // The message leads to the new guest, wherever the list has them.
  await page.getByRole("button", { name: ro("Show in the list") }).click();
  await expect(page.getByRole("row").filter({ hasText: names[1]! })).toBeInViewport();
});

test("ticking the plus-one opens their name right there", async ({ page }) => {
  const dialog = await openForm(page);
  await dialog.getByLabel(ro("Bringing a plus-one")).check();
  const name = dialog.locator(".partner-details").getByLabel(ro("Full name"));
  await expect(name).toBeFocused();
  await expect(name).toBeInViewport();
});

test("a name that is on the list already is asked about", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Paula");
  await addGuest(request, name);
  const dialog = await openForm(page);
  await dialog.getByLabel(ro("Full name")).fill(name.toUpperCase());
  await dialog.getByLabel(ro("Guest type")).selectOption("friend");
  await dialog.getByLabel(ro("Side")).selectOption("bride");
  await dialog.getByRole("button", { name: ro("Save details"), exact: true }).click();
  const question = page.getByRole("dialog", { name: ro("Already on the list: {names}", { names: name }) });
  await expect(question).toBeVisible();
  await question.getByRole("button", { name: ro("Cancel") }).click();
  await expect(question).toBeHidden();
  await dialog.getByRole("button", { name: ro("Save details"), exact: true }).click();
  await question.getByRole("button", { name: ro("Add anyway") }).click();
  await expect(dialog).toBeHidden();
});

test("Tab never stops on a field behind the bar with Save", async ({ page, isMobile }) => {
  test.skip(isMobile, "no Tab key");
  await page.setViewportSize({ width: 1366, height: 768 });
  const dialog = await openForm(page);
  const bar = dialog.locator(".dialog-actions");
  for (let step = 0; step < 20; step += 1) {
    await page.keyboard.press("Tab");
    const covered = await page.evaluate(() => {
      const [field, actions] = [document.activeElement, document.querySelector("dialog[open] .dialog-actions")];
      if (!field || !actions || actions.contains(field) || !field.closest(".form-grid")) return false;
      return field.getBoundingClientRect().bottom > actions.getBoundingClientRect().top;
    });
    expect(covered, `stop ${step}`).toBe(false);
  }
  await expect(bar).toBeVisible();
});
