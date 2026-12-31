/** Importing a list of guests: pasted, looked over, added, and taken back. */
import { expect, test, type Page } from "@playwright/test";
import { addGuest, expectNoHorizontalScroll, openDialog, ro, uniqueName, openMore } from "./helpers";

async function openImport(page: Page) {
  await page.goto("/guests");
  const dialog = page.getByRole("dialog", { name: ro("Import a list") });
  await openMore(page);
  await openDialog(page.getByRole("button", { name: ro("Import a list") }), dialog);
  return dialog;
}

const namesOnList = async (page: Page) =>
  ((await (await page.request.get("/api/v1/guests?limit=1000")).json()) as Array<{ name: string }>).map(
    ({ name }) => name,
  );

test("a pasted list is shown, then added at once and taken back", async ({ page, request }, testInfo) => {
  const [first, second, known] = ["Simona", "Horia", "Livia"].map((name) => uniqueName(testInfo, name)) as [
    string,
    string,
    string,
  ];
  await addGuest(request, known);
  const dialog = await openImport(page);
  await expect(dialog.getByRole("region", { name: ro("What else you can write") })).toContainText("Ana Pop + 2 copii");
  await dialog.getByLabel(ro("The list")).fill(`1. ${first} - 0722 334 455\n2. ${second}\n\n3. ${known}`);
  await dialog.getByLabel(ro("Side")).selectOption("groom");
  await dialog.getByRole("button", { name: ro("See the guests") }).click();

  await expect(dialog.getByRole("checkbox", { name: first })).toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: known })).not.toBeChecked();
  await expect(dialog.getByText(ro("Already on the list: {names}", { names: known }))).toBeVisible();
  await expectNoHorizontalScroll(page);
  await dialog.getByRole("button", { name: "Adaugă 2 invitați" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("2 invitați adăugați.")).toBeVisible();
  expect(await namesOnList(page)).toEqual(expect.arrayContaining([first, second]));

  await page.getByRole("button", { name: ro("Undo"), exact: true }).click();
  await expect(page.getByText(ro("Change undone."))).toBeVisible();
  expect(await namesOnList(page)).not.toContain(first);
});

test("a column that was read wrong can be corrected", async ({ page }) => {
  const dialog = await openImport(page);
  await dialog.getByLabel(ro("The list")).fill("Nume\tPorecla\nIustina Moga\tIusti\nSorin Albu\tSori");
  await dialog.getByRole("button", { name: ro("See the guests") }).click();
  await expect(dialog.getByRole("checkbox")).toHaveCount(2);
  await dialog.getByRole("combobox", { name: "Iusti", exact: true }).selectOption("notes");
  await expect(dialog.getByRole("listitem").filter({ hasText: "Iustina Moga" })).toContainText("Iusti");
  await dialog.getByRole("button", { name: ro("Back to the list") }).click();
  await expect(dialog.getByLabel(ro("The list"))).toHaveValue(/Iustina Moga/);
});

test("the example file can be brought back as a list", async ({ page }) => {
  const dialog = await openImport(page);
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: ro("See an example") }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("exemplu-lista-invitati.csv");
  await expect(dialog.getByRole("status")).toContainText("exemplu-lista-invitati.csv");
  await dialog.locator('input[type="file"]').setInputFiles(await file.path());
  await expect(dialog.getByLabel(ro("The list"))).toHaveValue(/Ana Exemplu/);
  await dialog.getByRole("button", { name: ro("See the guests") }).click();
  await expect(dialog.getByRole("checkbox", { name: "Ana Exemplu" })).toBeChecked();
});
