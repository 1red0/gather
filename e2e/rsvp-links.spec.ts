/** Sending guests their private RSVP links. */
import { expect, type Page, test } from "@playwright/test";
import {
  addGuest,
  expectNoHorizontalScroll,
  openMore,
  popupsClosed,
  ro,
  rsvpLink,
  uniqueName,
  unfold,
} from "./helpers";
import { MOCK_COUPLE } from "./mock-data";

/** The row of a guest, found by their name. */
async function rowOf(page: Page, name: string) {
  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  return unfold(page.getByRole("row").filter({ hasText: name }));
}
const linkButton = new RegExp(`^${ro("RSVP link")}`);
const dialogFor = (page: Page, name: string) =>
  page.getByRole("dialog", { name: ro("Invitation for {names}", { names: name }) });

test("a guest's link comes in a message ready for their WhatsApp chat", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Lavinia");
  await addGuest(request, name, { phone: "0712 345 678" });
  const row = await rowOf(page, name);
  await row.getByRole("button", { name: `${ro("RSVP link")}: ${name}. ${ro("No link yet")}` }).click();
  const dialog = dialogFor(page, name);
  const message = dialog.getByRole("textbox");
  await expect(message).toHaveValue(/^Bună! [^]*\/rsvp\/[\w-]{20,}/);
  await expectNoHorizontalScroll(page);
  const whatsApp = dialog.getByRole("link", { name: ro("Send on WhatsApp") });
  await expect(whatsApp).toHaveAttribute("href", /^https:\/\/wa\.me\/40712345678\?text=.*rsvp/);
  await dialog.getByRole("radio", { name: "English" }).click();
  await expect(message).toHaveValue(/\?lang=en/);
  await message.fill("Come and dance");
  await expect(whatsApp).toHaveAttribute("href", /text=Come%20and%20dance$/);
  await dialog.getByRole("button", { name: ro("Close dialog") }).click();
  await expect(dialog).toBeHidden();
  // The list knows of the link at once.
  await expect(
    row.getByRole("button", { name: `${ro("RSVP link")}: ${name}. ${ro("Link created, no online reply")}` }),
  ).toBeVisible();
});

test("a guest's link is copied where the Clipboard API never answers", async ({ page, request }, testInfo) => {
  // Chrome on iPhone holds Clipboard API calls until the app approves them.
  await page.addInitScript(() => {
    const never = () => new Promise(() => {});
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { write: never, writeText: never } });
    document.addEventListener("copy", (event) => {
      const field = event.target as HTMLTextAreaElement;
      document.documentElement.dataset.copied = field.value.slice(field.selectionStart, field.selectionEnd);
    });
  });
  const name = uniqueName(testInfo, "Ilinca");
  await addGuest(request, name);
  const row = await rowOf(page, name);
  await row.getByRole("button", { name: linkButton }).click();
  const dialog = dialogFor(page, name);
  await dialog.getByRole("button", { name: ro("Copy only the link") }).click();
  await expect(dialog.getByRole("button", { name: ro("Copied") })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-copied", /^http[^ ]*\/rsvp\/[\w-]{20,}$/);
  await dialog.getByRole("button", { name: ro("Copy message") }).click();
  await expect(page.locator("html")).toHaveAttribute("data-copied", /^Bună! [^]*\/rsvp\//);
});

test("the invitation page says who still has to be sent theirs", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Sorina");
  const guest = await addGuest(request, name);
  await page.goto("/guests");
  await openMore(page);
  await page
    .getByRole("main")
    .getByRole("link", { name: ro("The invitation") })
    .click();
  const step = (label: string) => page.getByRole("radio", { name: new RegExp(`^${ro(label)}`) });
  const row = page.locator(".sending-list li").filter({ hasText: name });
  const showAll = page.getByRole("button", { name: ro("Show all") });
  await expect(step("To send")).toBeChecked();
  if (await showAll.isVisible()) await showAll.click();
  await row.getByRole("button").click();
  const dialog = dialogFor(page, name);
  const close = dialog.getByRole("button", { name: ro("Close dialog") });
  await expect(dialog).toBeVisible();
  await close.click();
  // Only looked at, so it still has to be sent.
  await expect(row).toBeVisible();
  await row.getByRole("button").click();
  await dialog.getByRole("button", { name: ro("Copy message") }).click();
  await expect(row).toHaveCount(0);
  await close.click();
  await step("Sent").click();
  if (await showAll.isVisible()) await showAll.click();
  await expect(row).toBeVisible();

  await request.patch(`/api/v1/guests/${guest.id}/rsvp`, { data: { status: "yes" } });
  await page.reload();
  await step("Answered").click();
  if (await showAll.isVisible()) await showAll.click();
  await expect(row).toBeVisible();
});

test("the couple and godparents get no RSVP link", async ({ page }) => {
  await page.goto("/guests");
  await page.getByRole("searchbox").fill(MOCK_COUPLE.bride);
  // The bride's row and the groom's (shown as her partner).
  const rows = page.getByRole("row").filter({ hasText: MOCK_COUPLE.bride });
  await expect(rows).toHaveCount(2);
  await expect(rows.getByRole("button", { name: linkButton })).toHaveCount(0);
  await unfold(rows.first());
  await expect(rows.first().getByRole("button", { name: ro("Edit") })).toBeVisible();
});

test("changing an answer by hand asks what happens to the guest's message", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Tudora");
  const guest = await addGuest(request, name);
  const link = await rsvpLink(request, guest.id);
  const message = "Fără gluten, vă rog";
  const reply = { status: "yes", plus_one: null, menus: {}, children_menus: [], message };
  const replied = await request.post(`/api${new URL(link, "http://localhost").pathname}`, { data: reply });
  expect(replied.ok(), await replied.text()).toBeTruthy();
  const saved = async () => (await request.get(`/api/v1/guests/${guest.id}`)).json() as Promise<unknown>;

  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  const answer = page.getByRole("combobox", { name: ro("RSVP for {name}", { name }) });
  const dialog = page.getByRole("dialog", { name: ro("Keep the guest's message?") });
  await expect(answer).toHaveValue("yes");

  // Closing the question changes nothing.
  await answer.selectOption("no");
  await expect(dialog.getByText(message)).toBeVisible();
  await expectNoHorizontalScroll(page);
  await dialog.getByRole("button", { name: ro("Cancel") }).click();
  // Gone from the page, not only hidden: a question asked in between would go with it.
  await expect(page.locator("dialog")).toHaveCount(0);
  await expect(answer).toHaveValue("yes");
  await popupsClosed(page);

  await answer.selectOption("no");
  await dialog.getByRole("button", { name: ro("Keep the message") }).click();
  await expect(dialog).toBeHidden();
  await expect(answer).toHaveValue("no");
  expect(await saved()).toMatchObject({ rsvp_status: "no", rsvp_message: message });
  await popupsClosed(page);

  await answer.selectOption("pending");
  await dialog.getByRole("button", { name: ro("Delete the message") }).click();
  await expect(dialog).toBeHidden();
  await expect(answer).toHaveValue("pending");
  expect(await saved()).toMatchObject({ rsvp_status: "pending", rsvp_message: null });

  // Without a message there is nothing to ask.
  await answer.selectOption("yes");
  await expect(answer).toHaveValue("yes");
  await expect.poll(saved).toMatchObject({ rsvp_status: "yes" });
  await expect(dialog).toBeHidden();
});
