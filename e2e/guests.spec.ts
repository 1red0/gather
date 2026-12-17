import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, ro, uniqueName } from "./helpers";

test("the couple adds a guest and sets their answer", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Andreea");
  await page.goto("/guests");
  await page.getByRole("button", { name: ro("Add guest") }).click();

  const dialog = page.getByRole("dialog", { name: ro("Add guest") });
  await dialog.getByLabel(ro("Full name")).fill(name);
  await dialog.getByLabel(ro("Guest type")).selectOption({ label: ro("Friend") });
  await dialog.getByLabel(ro("Side")).selectOption({ label: ro("Groom's side") });
  await dialog.getByLabel(ro("Menu")).selectOption({ label: ro("Standard") });
  await expectNoHorizontalScroll(page);
  await dialog.getByRole("button", { name: ro("Save details") }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("searchbox").fill(name);
  const answer = page.getByRole("combobox", { name: ro("RSVP for {name}", { name }) });
  await expect(answer).toHaveValue("pending");
  await answer.selectOption("yes");

  // Saved on the server, not only on screen.
  await expect
    .poll(async () => {
      const guests = (await (await request.get("/api/v1/guests")).json()) as Array<{ name: string; rsvp_status: string }>;
      return guests.find((guest) => guest.name === name)?.rsvp_status;
    })
    .toBe("yes");
});

test("the guest list shows the mock guests", async ({ page }) => {
  await page.goto("/guests");
  for (const name of ["Ioana Exemplu", "Mihai Exemplu", "Elena Fictiv"]) {
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
  }
  await expectNoHorizontalScroll(page);
});
