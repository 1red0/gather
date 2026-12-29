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
