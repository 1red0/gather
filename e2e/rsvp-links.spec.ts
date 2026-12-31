/** Getting a guest's private RSVP link, also where the browser's copy fails. */
import { expect, test } from "@playwright/test";
import { addGuest, expectNoHorizontalScroll, ro, rsvpLink, uniqueName, unfold } from "./helpers";
import { MOCK_COUPLE } from "./mock-data";

test("the couple gets a guest's private RSVP link", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Lavinia");
  await addGuest(request, name);
  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  await (
    await unfold(page.getByRole("row").filter({ hasText: name }))
  )
    .getByRole("button", { name: new RegExp(`^${ro("RSVP link")}`) })
    .click();
  // Copied straight away where the browser allows it, otherwise shown with its own Copy button.
  const copied = page
    .getByRole("status")
    .filter({ hasText: ro("RSVP link for {name} copied. Send it by message or email.", { name }) });
  const dialog = page.getByRole("dialog", { name: ro("RSVP link for {name}:", { name }) });
  await expect(copied.or(dialog)).toBeVisible();
  if (await dialog.isVisible()) {
    await expect(dialog.getByRole("textbox", { name: ro("RSVP link") })).toHaveValue(/\/rsvp\/[\w-]{20,}$/);
    await expectNoHorizontalScroll(page);
    await dialog.getByRole("button", { name: ro("Close dialog") }).click();
    await expect(dialog).toBeHidden();
  }
});

test("a first RSVP link shows up even when the browser never finishes the copy", async ({
  page,
  request,
}, testInfo) => {
  // Some browsers leave a copy started on the tap pending while the link is
  // still being made: the list must refresh and the link must still be shown.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { write: () => new Promise(() => {}), writeText: () => Promise.reject(new Error("NotAllowedError")) },
    });
    Object.defineProperty(document, "execCommand", { value: () => false });
  });
  const name = uniqueName(testInfo, "Sorina");
  await addGuest(request, name);
  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  const row = page.getByRole("row").filter({ hasText: name });
  await unfold(row);
  await row.getByRole("button", { name: `${ro("RSVP link")}: ${name}. ${ro("No link yet")}` }).click();
  const dialog = page.getByRole("dialog", { name: ro("RSVP link for {name}:", { name }) });
  await expect(dialog.getByRole("textbox", { name: ro("RSVP link") })).toHaveValue(/\/rsvp\/[\w-]{20,}$/);
  await dialog.getByRole("button", { name: ro("Close dialog") }).click();
  await expect(
    row.getByRole("button", { name: `${ro("RSVP link")}: ${name}. ${ro("Link created, no online reply")}` }),
  ).toBeVisible();
});

test("a guest's RSVP link is copied on the first tap where the Clipboard API never answers", async ({
  page,
  request,
}, testInfo) => {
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
  const guest = await addGuest(request, name);
  const { token } = (await (await request.post(`/api/v1/guests/${guest.id}/rsvp-link`)).json()) as { token: string };
  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  // Nothing to wait for: the link is already in the list.
  await page.route("**/rsvp-link", (route) => route.abort());
  await (
    await unfold(page.getByRole("row").filter({ hasText: name }))
  )
    .getByRole("button", { name: new RegExp(`^${ro("RSVP link")}`) })
    .click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: ro("RSVP link for {name} copied. Send it by message or email.", { name }) }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-copied", new RegExp(`/rsvp/${token}$`));
});

test("the couple and godparents get no RSVP link", async ({ page }) => {
  await page.goto("/guests");
  await page.getByRole("searchbox").fill(MOCK_COUPLE.bride);
  // The bride's row and the groom's (shown as her partner).
  const rows = page.getByRole("row").filter({ hasText: MOCK_COUPLE.bride });
  await expect(rows).toHaveCount(2);
  await expect(rows.getByRole("button", { name: new RegExp(`^${ro("RSVP link")}`) })).toHaveCount(0);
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

  await answer.selectOption("no");
  await dialog.getByRole("button", { name: ro("Keep the message") }).click();
  await expect(dialog).toBeHidden();
  await expect(answer).toHaveValue("no");
  expect(await saved()).toMatchObject({ rsvp_status: "no", rsvp_message: message });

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
