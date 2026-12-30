/** Seating guests at tables, and the plan's downloads. */
import { expect, test, type Page } from "@playwright/test";
import { addGuest, expectDownload, expectNoHorizontalScroll, ro, showTables, uniqueName } from "./helpers";
import { MOCK_COUPLE, MOCK_TABLE } from "./mock-data";
import { REFUSALS } from "../src/shared/domain/refusals";

/** Opens a table's card when it is folded (on a phone). */
async function openTable(page: Page, title: RegExp) {
  const heading = page.getByRole("button", { name: title }).and(page.locator("[aria-expanded]"));
  if ((await heading.getAttribute("aria-expanded")) === "false") await heading.click();
}

test("seating: a confirmed guest is seated at a table and taken off again", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Sorin");
  const guest = await addGuest(request, name, { rsvp_status: "yes" });
  const tableOf = async () =>
    ((await (await request.get(`/api/v1/guests/${guest.id}`)).json()) as { table_id: number | null }).table_id;

  await page.goto("/seating");
  await page.getByRole("searchbox").fill(name);
  await page
    .getByRole("button", { name: new RegExp(name) })
    .first()
    .click();
  const bar = page.getByRole("region", { name: ro("Seat the selected guest") });
  const picker = bar.getByLabel(ro("Table"));
  const option = picker.locator("option").filter({ hasText: MOCK_TABLE });
  await picker.selectOption(await option.getAttribute("value"));
  await bar.getByRole("button", { name: ro("Seat"), exact: true }).click();
  await expect.poll(tableOf).not.toBeNull();
  await expectNoHorizontalScroll(page);

  // On a phone, the tables are on their own tab.
  await page.goto("/seating");
  await showTables(page);
  await openTable(page, new RegExp(MOCK_TABLE));
  await page
    .getByRole("button", { name: new RegExp(name) })
    .first()
    .click();
  await page
    .getByRole("region", { name: ro("Seat the selected guest") })
    .getByRole("button", { name: ro("Unseat") })
    .click();
  await expect.poll(tableOf).toBeNull();
});

test("seating: a table is added, edited, deleted and brought back", async ({ page }, testInfo) => {
  const name = uniqueName(testInfo, "Masa");
  await page.goto("/seating");
  await expect(page.getByRole("complementary", { name: ro("Guests without a table") })).toBeAttached();

  // Add (the button works on a phone too, without switching tabs)
  await expect(async () => {
    await page.getByRole("button", { name: ro("Add table") }).click();
    await expect(page.getByRole("dialog", { name: ro("Add table") })).toBeVisible({ timeout: 1000 });
  }).toPass();
  const addDialog = page.getByRole("dialog", { name: ro("Add table") });
  await addDialog.getByLabel(ro("Optional name")).fill(name);
  await addDialog.getByLabel(new RegExp(`^${ro("Table type")}`)).selectOption("guests");
  // Any size from 2 to 15 seats, not only 8 or 10
  await addDialog.getByLabel(new RegExp(`^${ro("Seat capacity")}`)).fill("12");
  await expectNoHorizontalScroll(page);
  await addDialog.getByRole("button", { name: ro("Save details") }).click();
  await expect(addDialog).toBeHidden();
  await expect(page.getByRole("status")).toContainText(ro("Table added."));

  await showTables(page);
  const card = page.locator("article.seat-table").filter({ hasText: name });
  await expect(card).toHaveCount(1);
  await expect(card.locator(".seat-count")).toHaveText("0/12");
  await openTable(page, new RegExp(name));

  // Edit its notes and its number: 1 is the wedding party table's
  const notes = `${name} lângă fereastră`;
  // A number no other test (or browser) picks, from the unique name.
  const number = 100 + Array.from(name).reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 800, 0);
  await card.getByRole("button", { name: new RegExp(`^${ro("Edit")}: `) }).click();
  const editDialog = page.getByRole("dialog", { name: ro("Edit table") });
  await editDialog.getByLabel(new RegExp(`^${ro("Private notes")}`)).fill(notes);
  const numberField = editDialog.getByLabel(new RegExp(`^${ro("Table number")}`));
  await numberField.fill("1");
  await editDialog.getByRole("button", { name: ro("Save changes") }).click();
  await expect(editDialog.getByRole("alert")).toContainText(ro(REFUSALS.numberKept, { number: 1 }));
  await numberField.fill(String(number));
  await editDialog.getByRole("button", { name: ro("Save changes") }).click();
  await expect(editDialog).toBeHidden();
  await expect(page.getByRole("status")).toContainText(ro("Table updated."));
  await expect(card).toContainText(notes);
  await expect(card.locator(".seat-table-name")).toHaveText(`${ro("Table {id}", { id: number })} · ${name}`);

  // Delete: no confirmation box, the message offers Undo instead
  await card.getByRole("button", { name: new RegExp(`^${ro("Delete")}: `) }).click();
  await expect(page.getByRole("status")).toContainText(ro("Table deleted."));
  await expect(card).toHaveCount(0);

  // Undo from History
  await page.goto("/history");
  const entry = page
    .locator(".history-item")
    .filter({ hasText: name })
    .filter({ hasText: ro("Deleted") })
    .first();
  await entry.getByRole("button", { name: ro("Revert") }).click();
  await expect(page.getByRole("status")).toContainText(ro("Change reverted."));
  await page.goto("/seating");
  await showTables(page);
  await expect(page.locator("article.seat-table").filter({ hasText: name })).toHaveCount(1);
});

test("seating: the plan downloads as a PDF and a CSV", async ({ page }) => {
  await page.goto("/seating");
  await showTables(page);
  await openTable(page, /^Masa 1 /);
  await expect(page.getByRole("button", { name: new RegExp(MOCK_COUPLE.bride) }).first()).toBeVisible();
  const pdf = await expectDownload(page, () => page.getByRole("button", { name: ro("Export PDF") }).click(), "pdf");
  // With the drawings of the look (vines, unless the couple picks another); a PDF without them is plain.
  expect(pdf.includes("/Subtype /Image")).toBe(true);
  const csv = await expectDownload(page, () => page.getByRole("button", { name: ro("Download CSV") }).click(), "csv");
  expect(csv.toString("utf8")).toContain(MOCK_COUPLE.bride);
});

test("seating: the page buttons keep their size while the PDF is made", async ({ page }) => {
  // Hold the export's event lookup so the button stays busy while we measure.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/v1/event", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/seating");
  await showTables(page);
  const buttons = page.locator(".seating-actions > *");
  const sizes = () =>
    buttons.evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().width)));
  const exportButton = page.getByRole("button", { name: ro("Export PDF") });
  await expect(exportButton).toBeEnabled();
  const before = await sizes();

  const download = page.waitForEvent("download");
  await exportButton.click();
  await expect(exportButton).toHaveAttribute("aria-busy", "true");
  expect(await sizes()).toEqual(before);
  await expectNoHorizontalScroll(page);

  release();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
});
