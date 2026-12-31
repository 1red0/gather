import path from "node:path";

import { expect, test, type APIRequestContext, type Locator, type Page, type TestInfo } from "@playwright/test";

import { resource } from "@/features/records/model/resources";
import { setCurrentLang } from "../src/shared/i18n";
import { expectNoHorizontalScroll, expectZip, openDialog, popupsClosed, ro, uniqueName } from "./helpers";
import { REFUSALS } from "../src/shared/domain/refusals";

setCurrentLang("ro");
const { phrases } = resource("other-expenses");

/** A made-up receipt as an iPhone saves photos: HEIC, 3200 × 2400. */
const HEIC = path.join(__dirname, "fixtures", "bon.heic");
const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n") });

const rowWith = (page: Page, text: string) => page.getByRole("row").filter({ hasText: text });
const files = (dialog: Locator) => dialog.getByRole("group", { name: ro("Files"), exact: true });
/** The file field behind "Add files" / "Add receipt" (it lies unseen over the button). */
const picker = (group: Locator) => group.locator('input[type="file"]:not([data-camera])');

async function openEditor(page: Page, marker: string) {
  await page.getByRole("searchbox").fill(marker);
  await rowWith(page, marker)
    .getByRole("button", { name: ro("Edit") })
    .click();
  return page.getByRole("dialog", { name: phrases.edit });
}

/** An expense of this test's own, saved through the API and open in its form. */
async function savedExpense(page: Page, request: APIRequestContext, testInfo: TestInfo, first: string) {
  const marker = uniqueName(testInfo, first);
  expect(
    (await request.post("/api/v1/other-expenses", { data: { category: "other", name: marker } })).ok(),
  ).toBeTruthy();
  await page.goto("/other-expenses");
  return { marker, edit: await openEditor(page, marker) };
}

test("receipts: added with a new expense and its payment", async ({ page }, testInfo) => {
  const marker = uniqueName(testInfo, "Chitante");
  await page.goto("/other-expenses");
  const add = page.getByRole("dialog", { name: phrases.add });
  await openDialog(page.getByRole("button", { name: phrases.add }), add);
  await add.getByLabel(new RegExp(`^${ro("Details")}`)).fill(marker);
  // Payments wait for a price.
  const addPayment = add.getByRole("button", { name: ro("Add payment") });
  await expect(addPayment).toBeDisabled();
  await expect(add.getByText(ro(REFUSALS.priceNeeded))).toBeVisible();
  await add.getByLabel(`${ro("Price")} (RON)`).fill("300");
  await expect(add.getByText(ro(REFUSALS.priceNeeded))).toBeHidden();

  // Files of something not saved yet wait for Save. The second payment is
  // older, so the saved list shows it first: its receipt must stay with it.
  await picker(files(add)).setInputFiles(pdf("contract.pdf"));
  await expect(files(add).getByText(ro("Added when you save"))).toBeVisible();
  for (const n of [1, 2]) {
    await addPayment.click();
    await add.getByLabel(ro("Payment {n}: amount", { n })).fill(String(n * 100));
  }
  await add.getByLabel(ro("Payment {n}: date", { n: 2 })).fill("2026-11-02");
  await picker(add.getByRole("group", { name: ro("Payment {n}: receipt", { n: 2 }) })).setInputFiles(
    pdf("bon-200.pdf"),
  );
  await expect(add.getByText(ro("Added when you save"))).toHaveCount(2);
  await expectNoHorizontalScroll(page);
  await add.getByRole("button", { name: ro("Save details") }).click();
  await expect(add).toBeHidden();

  const edit = await openEditor(page, marker);
  await expect(rowWith(page, marker).locator(".files-badge")).toContainText("2");
  await expect(edit.getByLabel(ro("Payment {n}: amount", { n: 1 }))).toHaveValue("200");
  await expect(
    edit.getByRole("group", { name: ro("Payment {n}: receipt", { n: 1 }) }).getByRole("link", { name: "bon-200.pdf" }),
  ).toBeVisible();
});

test("receipts: added to a saved expense, opened, removed and brought back", async ({ page, request }, testInfo) => {
  const { marker, edit } = await savedExpense(page, request, testInfo, "Salvate");
  await picker(files(edit)).setInputFiles(pdf("contract.pdf"));
  await expect(files(edit).getByRole("link", { name: "contract.pdf" })).toBeVisible();

  // Of a saved expense, files are added and removed at once.
  await picker(files(edit)).setInputFiles(HEIC);
  const photo = files(edit).getByRole("link", { name: "bon.jpg" });
  await expect(photo).toBeVisible({ timeout: 20_000 });
  const response = await page.request.get((await photo.getAttribute("href"))!);
  expect(response.headers()["content-type"]).toBe("image/jpeg");
  const url = await photo.getAttribute("href");
  const width = await page.evaluate(
    async (src) => (await createImageBitmap(await (await fetch(src!)).blob())).width,
    url,
  );
  expect(width).toBe(2500);

  await files(edit)
    .getByRole("button", { name: ro("Remove file {name}", { name: "contract.pdf" }) })
    .click();
  await page
    .getByRole("dialog", { name: ro("Delete {name}?", { name: "contract.pdf" }) })
    .getByRole("button", { name: ro("Delete"), exact: true })
    .click();
  await expect(files(edit).getByRole("link", { name: "contract.pdf" })).toHaveCount(0);
  await files(edit)
    .getByRole("button", { name: ro("Undo") })
    .click();
  await expect(files(edit).getByRole("link", { name: "contract.pdf" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await edit.getByRole("button", { name: ro("Cancel") }).click();
  await expect(edit).toBeHidden();
  await expect(rowWith(page, marker).locator(".files-badge")).toContainText("2");
  await popupsClosed(page);

  await page.goto("/expenses");
  await expect(rowWith(page, marker).locator(".files-badge")).toContainText("2");
});

test("receipts: a file can be deleted permanently, after a warning", async ({ page, request }, testInfo) => {
  const { marker, edit } = await savedExpense(page, request, testInfo, "Definitiv");
  const permanently = page.getByRole("button", { name: ro("Delete permanently"), exact: true });
  for (const name of ["unu.pdf", "doi.pdf"]) {
    await picker(files(edit)).setInputFiles(pdf(name));
    await expect(files(edit).getByRole("link", { name })).toBeVisible();
  }

  // Straight away; Escape only closes the question, not the expense.
  const remove = (name: string) =>
    files(edit)
      .getByRole("button", { name: ro("Remove file {name}", { name }) })
      .click();
  await remove("unu.pdf");
  await expect(
    page.getByText(ro("It is deleted from the storage too. This is irreversible: nobody can bring it back.")),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(permanently).toBeHidden();
  await expect(files(edit).getByRole("link", { name: "unu.pdf" })).toBeVisible();
  await remove("unu.pdf");
  await expectNoHorizontalScroll(page);
  await permanently.click();
  await expect(files(edit).getByText(ro("Deleted permanently"))).toBeVisible();
  await expect(files(edit).getByRole("button", { name: ro("Undo") })).toHaveCount(0);

  // Or after it was removed the usual way.
  await remove("doi.pdf");
  await page
    .getByRole("dialog", { name: ro("Delete {name}?", { name: "doi.pdf" }) })
    .getByRole("button", { name: ro("Delete"), exact: true })
    .click();
  await permanently.click();
  await page
    .getByRole("dialog", { name: ro("Delete {name} permanently?", { name: "doi.pdf" }) })
    .getByRole("button", { name: ro("Delete permanently") })
    .click();
  await expect(files(edit).getByText(ro("Deleted permanently"))).toHaveCount(2);
  await popupsClosed(page, 1);

  // Nothing about them can be undone from the history.
  await page.goto("/history");
  const entries = page
    .getByRole("listitem")
    .filter({ hasText: marker })
    .filter({ hasText: /unu\.pdf|doi\.pdf/ });
  await expect(entries).toHaveCount(5);
  await expect(entries.getByRole("button")).toHaveCount(0);
  await expect(entries.getByText(ro("Irreversible"), { exact: true })).toHaveCount(2);
});

test("receipts: even the smallest file shows on the bar of the storage", async ({ page, request }, testInfo) => {
  const { edit } = await savedExpense(page, request, testInfo, "Spatiu");
  await picker(files(edit)).setInputFiles(pdf("mic.pdf"));
  await expect(files(edit).getByRole("link", { name: "mic.pdf" })).toBeVisible();
  await page.goto("/settings");
  const filled = page.getByRole("region", { name: ro("Storage for receipts") }).locator(".cost-track > span");
  await expect.poll(async () => (await filled.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(6);
});

test("receipts: a file of another kind is refused with the reason", async ({ page, request }, testInfo) => {
  const { edit } = await savedExpense(page, request, testInfo, "Refuz");
  await picker(files(edit)).setInputFiles({ name: "lista.txt", mimeType: "text/plain", buffer: Buffer.from("text") });
  await expect(files(edit).getByRole("alert")).toHaveText(ro("Only photos, PDF and Word documents can be added."));
});

test("receipts: a tap on the button opens the file picker", async ({ page, request }, testInfo) => {
  const { edit } = await savedExpense(page, request, testInfo, "Alegere");
  const actions = files(edit).locator(".file-button:visible");
  // The camera button is there on phones only.
  await expect(actions).toHaveCount(testInfo.project.name === "iphone-safari" ? 2 : 1);
  for (const button of await actions.all()) {
    // Near its edge, where the field must reach too. click() waits for the opening dialog to stop moving.
    const height = await button.evaluate((element) => element.clientHeight);
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      button.click({ position: { x: 6, y: height - 6 } }),
    ]);
    await chooser.setFiles(pdf("oferta.pdf"));
    await expect(files(edit).getByText("oferta", { exact: false }).last()).toBeVisible();
  }
});

test("receipts: they are in the copy of the whole plan, under what they are for", async ({ page }, testInfo) => {
  const { marker, edit } = await savedExpense(page, page.request, testInfo, "Copie");
  await picker(files(edit)).setInputFiles(pdf("contract.pdf"));
  await expect(files(edit).getByRole("link", { name: /contract\.pdf/ })).toBeVisible();
  await page.goto("/settings");
  await expectNoHorizontalScroll(page);
  const copy = await expectZip(page, () => page.getByRole("button", { name: ro("Download everything") }).click());
  expect(new TextDecoder().decode(copy[`Fișiere/${marker}/contract.pdf`])).toContain("%PDF-1.4");
  expect(new TextDecoder().decode(copy["Furnizori.csv"])).toContain(marker);
});
