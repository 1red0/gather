import path from "node:path";

import { expect, test, type Locator, type Page } from "@playwright/test";

import { resource } from "../src/lib/client/resources";
import { setCurrentLang } from "../src/lib/i18n";
import { expectNoHorizontalScroll, ro, uniqueName } from "./helpers";

setCurrentLang("ro");
const { phrases } = resource("other-expenses");

/** A made-up receipt as an iPhone saves photos: HEIC, 3200 × 2400. */
const HEIC = path.join(__dirname, "fixtures", "bon.heic");
const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n") });

const rowWith = (page: Page, text: string) => page.getByRole("row").filter({ hasText: text });
const files = (dialog: Locator) => dialog.getByRole("group", { name: ro("Files"), exact: true });
/** The file field behind "Add files" / "Add receipt" (hidden: the button opens it). */
const picker = (group: Locator) => group.locator('input[type="file"]:not([data-camera])');

async function openEditor(page: Page, marker: string) {
  await page.getByRole("searchbox").fill(marker);
  await rowWith(page, marker).getByRole("button", { name: ro("Edit") }).click();
  return page.getByRole("dialog", { name: phrases.edit });
}

test("receipts: added with a new expense and its payment, opened, removed and brought back", async ({ page }, testInfo) => {
  const marker = uniqueName(testInfo, "Chitante");
  await page.goto("/other-expenses");
  const add = page.getByRole("dialog", { name: phrases.add });
  await expect(async () => {
    await page.getByRole("button", { name: phrases.add }).click({ timeout: 1000 });
    await expect(add).toBeVisible({ timeout: 1000 });
  }).toPass();
  await add.getByLabel(new RegExp(`^${ro("Details")}`)).fill(marker);

  // Files of something not saved yet wait for Save. The second payment is
  // older, so the saved list shows it first: its receipt must stay with it.
  await picker(files(add)).setInputFiles(pdf("contract.pdf"));
  await expect(files(add).getByText(ro("Added when you save"))).toBeVisible();
  for (const n of [1, 2]) {
    await add.getByRole("button", { name: ro("Add payment") }).click();
    await add.getByLabel(ro("Payment {n}: amount", { n })).fill(String(n * 100));
  }
  await add.getByLabel(ro("Payment {n}: date", { n: 2 })).fill("2026-11-02");
  await picker(add.getByRole("group", { name: ro("Payment {n}: receipt", { n: 2 }) })).setInputFiles(pdf("bon-200.pdf"));
  await expect(add.getByText(ro("Added when you save"))).toHaveCount(2);
  await expectNoHorizontalScroll(page);
  await add.getByRole("button", { name: ro("Save details") }).click();
  await expect(add).toBeHidden();

  const edit = await openEditor(page, marker);
  await expect(rowWith(page, marker).locator(".files-badge")).toContainText("2");
  await expect(edit.getByLabel(ro("Payment {n}: amount", { n: 1 }))).toHaveValue("200");
  await expect(edit.getByRole("group", { name: ro("Payment {n}: receipt", { n: 1 }) }).getByRole("link", { name: "bon-200.pdf" })).toBeVisible();

  // Of a saved expense, files are added and removed at once.
  await picker(files(edit)).setInputFiles(HEIC);
  const photo = files(edit).getByRole("link", { name: "bon.jpg" });
  await expect(photo).toBeVisible({ timeout: 20_000 });
  const response = await page.request.get((await photo.getAttribute("href"))!);
  expect(response.headers()["content-type"]).toBe("image/jpeg");
  const url = await photo.getAttribute("href");
  const width = await page.evaluate(async (src) => (await createImageBitmap(await (await fetch(src!)).blob())).width, url);
  expect(width).toBe(2500);

  await files(edit).getByRole("button", { name: ro("Remove file {name}", { name: "contract.pdf" }) }).click();
  await expect(files(edit).getByRole("link", { name: "contract.pdf" })).toHaveCount(0);
  await files(edit).getByRole("button", { name: ro("Undo") }).click();
  await expect(files(edit).getByRole("link", { name: "contract.pdf" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await edit.getByRole("button", { name: ro("Cancel") }).click();
  await expect(edit).toBeHidden();
  await expect(rowWith(page, marker).locator(".files-badge")).toContainText("3");

  await page.goto("/expenses");
  await expect(rowWith(page, marker).locator(".files-badge")).toContainText("3");
});

test("receipts: a file of another kind is refused with the reason", async ({ page, request }, testInfo) => {
  const marker = uniqueName(testInfo, "Refuz");
  expect((await request.post("/api/v1/other-expenses", { data: { category: "other", name: marker } })).ok()).toBeTruthy();
  await page.goto("/other-expenses");
  const edit = await openEditor(page, marker);
  await picker(files(edit)).setInputFiles({ name: "lista.txt", mimeType: "text/plain", buffer: Buffer.from("text") });
  await expect(files(edit).getByRole("alert")).toHaveText(ro("Only photos, PDF and Word documents can be added."));
});
