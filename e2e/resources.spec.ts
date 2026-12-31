import { expect, test, type Locator, type Page } from "@playwright/test";

import { resource } from "@/features/records/model/resources";
import { type FieldConfig, type ResourceKey } from "@/features/records/model/resource-config";
import { setCurrentLang } from "../src/shared/i18n";
import { expectNoHorizontalScroll, openDialog, ro, uniqueName } from "./helpers";

// The labels the screens show, in Romanian (the default language).
setCurrentLang("ro");

/**
 * Every list screen built on the shared resource page: add a record through
 * its form, find it, edit it, delete it, and bring it back from History.
 */
const SCREENS: Array<[key: ResourceKey, path: string]> = [
  ["venues", "/venues"],
  ["attires", "/attires"],
  ["decorations", "/decorations"],
  ["entertainments", "/entertainments"],
  ["photo-videos", "/photo-videos"],
  ["other-expenses", "/other-expenses"],
  ["tasks", "/tasks"],
];
// Tables are added on the seating page: see seating.spec.ts.

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A form field by its label; required fields add " *", and a hint may follow. */
function field(dialog: Locator, spec: FieldConfig): Locator {
  // The hint follows the label without a space, and starts with a capital.
  return dialog.getByLabel(new RegExp(`^${escape(spec.label)}( \\*)?(?!\\p{Ll})`, "u")).first();
}

/** Whether a field gets the marker. The name or description is what History shows for the record. */
const holdsText = (spec: FieldConfig) =>
  ["notes", "name", "description"].includes(spec.name) || (spec.required && (spec.kind ?? "text") === "text");

/** Fills what the form needs, with a marker the test can search for. */
async function fillForm(dialog: Locator, key: ResourceKey, marker: string) {
  const config = resource(key);
  for (const spec of config.fields) {
    const input = field(dialog, spec);
    // Some fields only show for some choices (a church's fees, say).
    if (!(await input.isVisible())) continue;
    if (holdsText(spec)) await input.fill(marker);
    else if (spec.name === "price") await input.fill("1234");
    else if (spec.required && spec.kind === "select" && !(await input.inputValue()))
      await input.selectOption({ index: 1 });
  }
}

/** The list row (a card on the phone) holding this text. */
const rowWith = (page: Page, text: string) => page.getByRole("row").filter({ hasText: text });

for (const [key, path] of SCREENS) {
  test(`${path}: add, edit, delete and undo`, async ({ page }, testInfo) => {
    const config = resource(key);
    const marker = uniqueName(testInfo, "Proba");
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(config.title);

    // Add
    await page.getByRole("button", { name: config.phrases.add }).click();
    const addDialog = page.getByRole("dialog", { name: config.phrases.add });
    await fillForm(addDialog, key, marker);
    await expectNoHorizontalScroll(page);
    await addDialog.getByRole("button", { name: ro("Save details") }).click();
    await expect(addDialog).toBeHidden();
    await expect(page.getByRole("status")).toContainText(config.phrases.added);

    const search = page.getByRole("searchbox");
    await search.fill(marker);
    await expect(rowWith(page, marker)).toHaveCount(1);

    // Edit
    const edited = `${marker} edited`;
    await rowWith(page, marker)
      .getByRole("button", { name: ro("Edit") })
      .click();
    const editDialog = page.getByRole("dialog", { name: config.phrases.edit });
    const notes = config.fields.find((spec) => spec.name === "notes")!;
    await field(editDialog, notes).fill(edited);
    await editDialog.getByRole("button", { name: ro("Save changes") }).click();
    await expect(editDialog).toBeHidden();
    await expect(page.getByRole("status")).toContainText(config.phrases.updated);
    await search.fill(edited);
    await expect(rowWith(page, marker)).toHaveCount(1);

    // Delete: no confirmation box, the message offers Undo instead
    await rowWith(page, marker)
      .getByRole("button", { name: ro("Delete") })
      .click();
    await expect(page.getByRole("status")).toContainText(config.phrases.deleted);
    await expect(rowWith(page, marker)).toHaveCount(0);

    // Undo from History
    await page.goto("/history");
    const entry = page
      .locator(".history-item")
      .filter({ hasText: marker })
      .filter({ hasText: ro("Deleted") })
      .first();
    await expect(entry).toBeVisible();
    await entry.getByRole("button", { name: ro("Revert") }).click();
    await expect(page.getByRole("status")).toContainText(ro("Change reverted."));
    await page.goto(path);
    await page.getByRole("searchbox").fill(marker);
    await expect(rowWith(page, marker)).toHaveCount(1);
  });
}

test("tasks are ticked off and back", async ({ page, request }, testInfo) => {
  const title = uniqueName(testInfo, "Sarcina");
  expect((await request.post("/api/v1/tasks", { data: { title } })).ok()).toBeTruthy();
  await page.goto("/tasks");
  await page.getByRole("searchbox").fill(title);
  const done = rowWith(page, title).getByRole("checkbox");
  await expect(done).not.toBeChecked();
  await done.check();
  await expect(done).toBeChecked();
  await expect
    .poll(async () => {
      const tasks = (await (await request.get("/api/v1/tasks?limit=1000")).json()) as Array<{
        title: string;
        done: boolean;
      }>;
      return tasks.find((task) => task.title === title)?.done;
    })
    .toBe(true);
  await done.uncheck();
  await expect(done).not.toBeChecked();
});

test("long names and notes stay within the page", async ({ page, request }, testInfo) => {
  const name = `${uniqueName(testInfo, "Lung")} ${"lung".repeat(15)}`;
  const data = { name, category: "other", notes: "O notiță lungă, pe un singur rând. ".repeat(4) };
  const made = await request.post("/api/v1/other-expenses", { data });
  expect(made.ok(), await made.text()).toBeTruthy();
  await page.goto("/other-expenses");
  await expect(rowWith(page, name)).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("a list sorts by one column at a time", async ({ page, request }, testInfo) => {
  const marker = uniqueName(testInfo, "Sortare");
  for (const [name, price] of [
    ["B", 300],
    ["A", 100],
    ["C", 200],
  ] as const) {
    expect(
      (await request.post("/api/v1/other-expenses", { data: { name: `${marker} ${name}`, price } })).ok(),
    ).toBeTruthy();
  }
  await page.goto("/other-expenses");
  const rows = page.locator("tbody tr");
  // Typed before hydration (WebKit is slower), the search is lost: type again until it filters.
  await expect(async () => {
    await page.getByRole("searchbox").fill(marker);
    await expect(rows).toHaveCount(3, { timeout: 1000 });
  }).toPass();
  const order = async () => (await rows.locator("td.cell-name").allInnerTexts()).map((text) => text.trim().slice(-1));

  // Phones show the rows as cards, with a "sort by" list instead of the headers.
  const phone = page.locator(".phone-sort select");
  const sortBy = async (column: string, dir: "ascending" | "descending") => {
    if (await phone.isVisible()) {
      await phone.selectOption({ label: ro(`{column}, ${dir}`, { column: ro(column) }) });
    } else {
      const header = page.getByRole("columnheader", { name: ro(column) });
      while ((await header.getAttribute("aria-sort")) !== dir) await header.getByRole("button").click();
    }
  };

  await expect.poll(order).toEqual(["B", "A", "C"]);
  await sortBy("Price", "ascending");
  await expect.poll(order).toEqual(["A", "C", "B"]);
  await sortBy("Price", "descending");
  await expect.poll(order).toEqual(["B", "C", "A"]);
  // Another column replaces the price sort.
  await sortBy("Details", "ascending");
  await expect.poll(order).toEqual(["A", "B", "C"]);
  if (!(await phone.isVisible())) {
    await expect(page.getByRole("columnheader", { name: ro("Price") })).toHaveAttribute("aria-sort", "none");
  }
});

test("an expense in the Other category can't be saved without details", async ({ page }, testInfo) => {
  const { phrases } = resource("other-expenses");
  await page.goto("/other-expenses");
  const add = page.getByRole("dialog", { name: phrases.add });
  await openDialog(page.getByRole("button", { name: phrases.add }), add);
  const category = add.getByLabel(new RegExp(`^${ro("Category")} \\*`));
  const details = add.getByLabel(new RegExp(`^${ro("Details")}`));
  const save = add.getByRole("button", { name: ro("Save details") });

  await expect(category).toHaveValue("other");
  await save.click();
  await expect(add.getByRole("alert")).toHaveText(ro("Check the fields marked in red."));
  await expect(details).toHaveAttribute("aria-invalid", "true");

  // A category that says what it is asks for nothing more, and the red goes away.
  await category.selectOption("rings");
  await expect(details).not.toHaveAttribute("required");
  await expect(add.locator(".is-invalid")).toHaveCount(0);

  await category.selectOption("other");
  await details.fill(uniqueName(testInfo, "Artificii"));
  await save.click();
  await expect(add).toBeHidden();
});

test("an expense's link opens from the list", async ({ page }, testInfo) => {
  const marker = uniqueName(testInfo, "Legatura");
  const { phrases } = resource("other-expenses");
  await page.goto("/other-expenses");
  const add = page.getByRole("dialog", { name: phrases.add });
  await openDialog(page.getByRole("button", { name: phrases.add }), add);
  await add.getByLabel(new RegExp(`^${ro("Details")}`)).fill(marker);
  await add.getByLabel(new RegExp(`^${ro("Link")}`)).fill("https://magazin.example.com/verighete");
  await add.getByRole("button", { name: ro("Save details") }).click();
  await expect(add).toBeHidden();

  await page.getByRole("searchbox").fill(marker);
  const link = rowWith(page, marker).getByRole("link", { name: ro("Open link") });
  await expect(link).toHaveAttribute("href", "https://magazin.example.com/verighete");
  await expect(link).toHaveAttribute("target", "_blank");
  await expectNoHorizontalScroll(page);
});

test("an item keeps the exchange rate of a chosen day, and the rest can follow today's", async ({ page }, testInfo) => {
  const marker = uniqueName(testInfo, "Curs");
  // BNR can't be asked from a test: the form shows this rate, the server stores none.
  await page.route("**/api/v1/exchange-rate?date=*", (route) =>
    route.fulfill({ json: { rate: 4.9, date: "2026-06-10", source: "BNR" } }),
  );
  await page.goto("/photo-videos");
  const phrases = resource("photo-videos").phrases;
  const add = page.getByRole("dialog", { name: phrases.add });
  await openDialog(page.getByRole("button", { name: phrases.add }), add);
  await fillForm(add, "photo-videos", marker);
  // No price: other tests convert the shared budget's total at one rate.
  await add.getByLabel(`${ro("Price")} (RON)`).fill("");
  // In lei the rates are out of the way; once one is chosen, they are in sight.
  await add.getByText(ro("Exchange rates, for the amounts in euros")).click();
  const rate = ro("Exchange rate");
  const rest = ro("Exchange rate for what is left to pay");
  await expect(add.getByRole("combobox", { name: rate, exact: true })).toHaveValue("today");
  await add.getByRole("combobox", { name: rate, exact: true }).selectOption("day");
  await add.getByLabel(ro("{label}: day", { label: rate }), { exact: true }).fill("2026-06-10");
  await expect(add.getByText("1 EUR = 4,9000 RON · BNR · 10 iun. 2026")).toBeVisible();
  await expect(add.getByRole("combobox", { name: rest, exact: true })).toHaveValue("same");
  await add.getByRole("combobox", { name: rest, exact: true }).selectOption("today");
  await expectNoHorizontalScroll(page);
  await add.getByRole("button", { name: ro("Save details") }).click();
  await expect(add).toBeHidden();

  await page.getByRole("searchbox").fill(marker);
  await rowWith(page, marker)
    .getByRole("button", { name: ro("Edit") })
    .click();
  const edit = page.getByRole("dialog", { name: phrases.edit });
  await expect(edit.getByLabel(ro("{label}: day", { label: rate }), { exact: true })).toHaveValue("2026-06-10");
  await expect(edit.getByRole("combobox", { name: rest, exact: true })).toHaveValue("today");
});

test("a restaurant is saved with only its name, and a wrong price folded away is shown", async ({ page }, testInfo) => {
  const { phrases } = resource("venues");
  await page.goto("/venues");
  const add = page.getByRole("dialog", { name: phrases.add });
  await openDialog(page.getByRole("button", { name: phrases.add }), add);
  await add.getByLabel(new RegExp(`^${ro("Venue name")}`)).fill(uniqueName(testInfo, "Vizitat"));
  const child = add.getByLabel(new RegExp(`^${ro("Children's menu price")}`));
  const fold = add.getByText(ro("Other menu prices: vegetarian, children, vendor teams"));
  await expect(child).toBeHidden();
  await fold.click();
  await child.fill("mult");
  await fold.click();
  await expect(child).toBeHidden();
  await add.getByRole("button", { name: ro("Save details") }).click();
  await expect(child).toBeFocused();
  await child.fill("");
  await add.getByRole("button", { name: ro("Save details") }).click();
  await expect(add).toBeHidden();
});

test("another currency keeps the numbers, says so and offers to convert them", async ({ page }) => {
  await page.goto("/demo/entertainments");
  const { phrases } = resource("entertainments");
  const add = page.getByRole("dialog", { name: phrases.add });
  await openDialog(page.getByRole("button", { name: phrases.add }), add);
  const currency = add.getByLabel(new RegExp(`^${ro("Currency")} \\*`));
  await add.getByLabel(`${ro("Price")} (RON)`).fill("5200");
  await currency.selectOption("EUR");
  await expect(add.getByLabel(`${ro("Price")} (EUR)`)).toHaveValue("5200");
  const convert = add.getByRole("button", { name: ro("Convert the amounts") });
  await expectNoHorizontalScroll(page);
  await convert.click();
  // The demo's rate is 5.20.
  await expect(add.getByLabel(`${ro("Price")} (EUR)`)).toHaveValue("1000");
  await expect(convert).toHaveCount(0);
  await expect(currency).toBeFocused();
});

test("an item in EUR takes payments one by one, and keeps them when edited", async ({ page }, testInfo) => {
  const marker = uniqueName(testInfo, "Plati");
  await page.goto("/other-expenses");
  const add = page.getByRole("dialog", { name: resource("other-expenses").phrases.add });
  await openDialog(page.getByRole("button", { name: resource("other-expenses").phrases.add }), add);
  await add.getByLabel(new RegExp(`^${ro("Details")}`)).fill(marker);
  await add.getByLabel(new RegExp(`^${ro("Currency")} \\*`)).selectOption("EUR");
  // The price is asked in the item's own currency.
  await add.getByLabel(`${ro("Price")} (EUR)`).fill("500");

  await add.getByRole("button", { name: ro("Add payment") }).click();
  await add.getByLabel(ro("Payment {n}: amount", { n: 1 })).fill("200");
  await add.getByRole("button", { name: ro("Add payment") }).click();
  await add.getByLabel(ro("Payment {n}: amount", { n: 2 })).fill("50");
  await expect(add.getByText(/250,00\s€/)).toBeVisible();
  await expectNoHorizontalScroll(page);
  await add.getByRole("button", { name: ro("Save details") }).click();
  await expect(add).toBeHidden();

  await page.getByRole("searchbox").fill(marker);
  await rowWith(page, marker)
    .getByRole("button", { name: ro("Edit") })
    .click();
  const edit = page.getByRole("dialog", { name: resource("other-expenses").phrases.edit });
  await expect(edit.getByLabel(ro("Payment {n}: amount", { n: 1 }))).toHaveValue("200");
  await edit.getByRole("button", { name: ro("Remove payment {n}", { n: 1 }) }).click();
  await expect(edit.getByLabel(ro("Payment {n}: amount", { n: 1 }))).toHaveValue("50");
  await edit.getByLabel(ro("Payment {n}: amount", { n: 1 })).fill("500");
  await edit.getByRole("button", { name: ro("Save changes") }).click();
  await expect(edit).toBeHidden();
  // The whole price is covered.
  await expect(rowWith(page, marker).getByText(ro("Paid"), { exact: true })).toBeVisible();
});

test("a price is read the way it is written, and paying more than it is said", async ({ page }, testInfo) => {
  const marker = uniqueName(testInfo, "Suma");
  const { phrases } = resource("other-expenses");
  await page.goto("/other-expenses");
  const add = page.getByRole("dialog", { name: phrases.add });
  await openDialog(page.getByRole("button", { name: phrases.add }), add);
  await add.getByLabel(new RegExp(`^${ro("Details")}`)).fill(marker);
  const price = add.getByLabel(`${ro("Price")} (RON)`);
  await price.fill("cinci mii");
  await expect(add.getByText(ro("Write the amount as 5000 or 5.000,50."))).toBeVisible();
  await price.fill("5.000");
  await expect(add.getByText(/= 5\.000,00\sRON/)).toBeVisible();

  await add.getByRole("button", { name: ro("Add payment") }).click();
  await add.getByLabel(ro("Payment {n}: amount", { n: 1 })).fill("5.500,50");
  await expect(add.getByText(/500,50\sRON mai mult decât prețul/)).toBeVisible();
  await expectNoHorizontalScroll(page);
  await add.getByRole("button", { name: ro("Save details") }).click();
  await expect(add).toBeHidden();
  await expect(rowWith(page, marker).getByText(/500,50\sRON peste cost/)).toBeVisible();
});
