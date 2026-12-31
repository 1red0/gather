/** Envelopes written down one after another, in lei and in euros. Each demo page has a wedding of its own. */
import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, openDialog, ro } from "./helpers";

test("gifts: envelopes are written down one after another, and one can be taken back", async ({ page }) => {
  await page.goto("/demo/expenses");
  const dialog = page.getByRole("dialog", { name: ro("Gifts, one after another") });
  await openDialog(page.getByRole("button", { name: ro("Write down gifts") }), dialog);
  const name = dialog.getByRole("combobox", { name: ro("Name on the envelope") });
  const amount = dialog.getByLabel(ro("Amount"));
  const save = dialog.getByRole("button", { name: ro("Save and go on") });

  await save.click();
  await expect(dialog.getByRole("alert")).toHaveText(ro("Pick a guest from the list."));

  await name.fill("Elena Ionescu");
  await dialog.getByRole("option", { name: /Elena Ionescu/ }).click();
  await amount.fill("500");
  await amount.press("Enter");
  await expect(dialog.getByRole("status")).toContainText("500,00 RON");
  await expect(name).toBeFocused();
  await expect(name).toHaveValue("");

  // The other of the two: one gift, now with euros too.
  await name.fill("Dan Ionescu");
  await dialog.getByRole("option", { name: /Dan Ionescu/ }).click();
  await expect(dialog.getByText(/Elena Ionescu are deja 500,00\sRON/)).toBeVisible();
  await amount.fill("100");
  await dialog.getByLabel(ro("Currency")).selectOption("EUR");
  await save.click();
  await expect(dialog.getByRole("status")).toContainText(/2 plicuri trecute: 500,00\sRON \+ 100,00\s€/);
  await expectNoHorizontalScroll(page);

  await dialog.getByRole("button", { name: ro("Undo the gift of {name}", { name: "Dan Ionescu" }) }).click();
  await expect(dialog.getByRole("status")).toContainText(/1 plic trecut: 500,00\sRON$/);
  await dialog.getByRole("button", { name: ro("Close"), exact: true }).click();
  await expect(dialog).toBeHidden();
});
