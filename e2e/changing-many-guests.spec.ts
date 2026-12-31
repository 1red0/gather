/** Several guests picked in the list and changed at once, and a whole ceremony list ticked in one go. */
import { expect, test } from "@playwright/test";
import { addGuest, expectNoHorizontalScroll, ro, uniqueName, openMore } from "./helpers";

test("several guests are changed at once and taken back, then deleted", async ({ page, request }, testInfo) => {
  const family = uniqueName(testInfo, "Multi");
  const names = [`${family} Unu`, `${family} Doi`];
  for (const name of names) await addGuest(request, name);
  const answers = async () =>
    ((await (await request.get("/api/v1/guests?limit=1000")).json()) as Array<{ name: string; rsvp_status: string }>)
      .filter(({ name }) => names.includes(name))
      .map(({ rsvp_status }) => rsvp_status);

  await page.goto("/guests");
  await page.getByRole("searchbox").fill(family);
  await expect(page.getByText("2 invitați", { exact: true })).toBeVisible();
  await openMore(page);
  await page.getByRole("button", { name: ro("Pick guests") }).click();
  const bar = page.getByRole("region", { name: ro("Change the picked guests") });
  await page.getByRole("checkbox", { name: ro("Pick {name}", { name: names[0]! }) }).check();
  await expect(bar.getByRole("status")).toHaveText("1 invitat ales");
  await bar.getByRole("button", { name: ro("Pick all {n}", { n: 2 }) }).click();
  await expect(bar.getByRole("status")).toHaveText("2 invitați aleși");
  await expectNoHorizontalScroll(page);

  await bar.getByRole("combobox").selectOption({ label: ro("Coming") });
  await bar.getByRole("button", { name: ro("Apply") }).click();
  await expect.poll(answers).toEqual(["yes", "yes"]);
  await page.getByRole("button", { name: ro("Undo"), exact: true }).click();
  await expect.poll(answers).toEqual(["pending", "pending"]);

  await bar.getByRole("button", { name: ro("Delete"), exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: ro("Delete permanently") })
    .click();
  await expect(bar).toBeHidden();
  expect(await answers()).toEqual([]);
});

test("everyone the search shows is ticked for City Hall at once", async ({ page, request }, testInfo) => {
  const family = uniqueName(testInfo, "Toti");
  for (const name of [`${family} Unu`, `${family} Doi`]) await addGuest(request, name);
  await page.goto("/event");
  const cityHall = page.getByRole("region", { name: ro("Coming to City Hall") });
  await cityHall.getByRole("searchbox").fill(family);
  await cityHall.getByRole("button", { name: ro("Tick all {n}", { n: 2 }) }).click();
  await expect(cityHall.getByRole("checkbox", { name: family, checked: true })).toHaveCount(2);
  await expect(cityHall.getByRole("button", { name: ro("Untick all {n}", { n: 2 }) })).toBeVisible();
  await cityHall.getByRole("button", { name: ro("Save list") }).click();
  await expect(cityHall.getByRole("button", { name: ro("Save list") })).toBeDisabled();
  await expectNoHorizontalScroll(page);
});
