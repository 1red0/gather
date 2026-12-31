/** The Event page: the venues, the time and the church ceremony. */
import { expect, test } from "@playwright/test";
import { addGuest, expectNoHorizontalScroll, ro, uniqueName } from "./helpers";
import { MOCK_VENUES } from "./mock-data";

test("event: shows the chosen venues and saves a new time", async ({ page, request }) => {
  await page.goto("/event");
  const party = page.getByRole("group", { name: new RegExp(ro("Restaurant")) }).first();
  await expect(party.getByRole("combobox")).toHaveValue(/\d+/);
  await expect(party.getByRole("combobox").locator("option:checked")).toHaveText(MOCK_VENUES.restaurant.name);

  const before = (await (await request.get("/api/v1/event")).json()) as { event_time: string };
  const time = party.getByLabel(ro("Time"), { exact: true });
  await time.fill(before.event_time === "18:00" ? "18:30" : "18:00");
  await page.getByRole("button", { name: ro("Save changes"), exact: true }).click();
  await expect
    .poll(async () => ((await (await request.get("/api/v1/event")).json()) as { event_time: string }).event_time)
    .not.toBe(before.event_time);
  await expectNoHorizontalScroll(page);
});

test("event: guests are invited to the church ceremony", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Bogdan");
  const guest = await addGuest(request, name);
  await page.goto("/event");
  const church = page.getByRole("region", { name: ro("Coming to the church") });
  await church.getByRole("searchbox").fill(name);
  await church.getByRole("checkbox", { name }).check();
  await church.getByRole("button", { name: ro("Save list") }).click();
  await expect
    .poll(
      async () =>
        ((await (await request.get(`/api/v1/guests/${guest.id}`)).json()) as { attends_church: boolean })
          .attends_church,
    )
    .toBe(true);
});

/** In the demo: the wedding here is shared with other tests, so its date stays. */
test("event: a new date asks what moves along, and one Undo puts everything back", async ({ page }) => {
  await page.goto("/demo/event");
  const party = page.getByRole("group", { name: new RegExp(ro("Restaurant")) }).first();
  const date = party.getByLabel(ro("Date"), { exact: true });
  await expect(date).toHaveValue(/^\d{4}-/);
  const before = await date.inputValue();
  const later = new Date(Date.parse(before) + 21 * 86_400_000).toISOString().slice(0, 10);
  await expect(async () => {
    await date.fill(later);
    await expect(page.getByText(ro("You have unsaved changes."))).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.getByRole("button", { name: ro("Save changes"), exact: true }).click();

  const question = page.getByRole("dialog");
  await expect(question.getByRole("heading")).toHaveText("Nunta se mută cu 21 de zile mai târziu");
  for (const choice of await question.getByRole("checkbox").all()) await expect(choice).toBeChecked();
  await expectNoHorizontalScroll(page);
  await question.getByRole("button", { name: ro("Move the wedding") }).click();
  await expect(question).toBeHidden();
  await expect(date).toHaveValue(later);
  await page.getByRole("button", { name: ro("Undo"), exact: true }).click();
  await expect(date).toHaveValue(before);
});

test("event: asks whether a ceremony after the party is right", async ({ page }) => {
  await page.goto("/demo/event");
  const church = page.getByRole("group", { name: new RegExp(ro("Religious ceremony · Church")) });
  await expect(async () => {
    await church.getByLabel(ro("Time"), { exact: true }).fill("23:30");
    await expect(page.getByText(ro("The religious ceremony is after the party. Is that right?"))).toBeVisible({
      timeout: 1000,
    });
  }).toPass();
});
