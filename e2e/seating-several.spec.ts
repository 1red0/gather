/** Several guests picked in the seating plan go to one table together, as one change. */
import { expect, test, type Page } from "@playwright/test";
import { addGuest, expectNoHorizontalScroll, ro, showPlan, uniqueName } from "./helpers";

const seatBar = (page: Page) => page.getByRole("region", { name: ro("Seat the selected guest") });

for (const view of ["list", "plan"] as const)
  test(`seating: several guests picked one by one sit down together (${view})`, async ({ page, request }, testInfo) => {
    const title = uniqueName(testInfo, `Toți ${view}`);
    const created = await request.post("/api/v1/tables", { data: { table_type: "guests", capacity: 8, name: title } });
    expect(created.ok(), await created.text()).toBeTruthy();
    const { id: table } = (await created.json()) as { id: number };
    const group = uniqueName(testInfo, `Grup ${view}`);
    const ids: number[] = [];
    for (const name of ["Unu", "Doi", "Trei"])
      ids.push((await addGuest(request, `${group} ${name}`, { rsvp_status: "yes" })).id);
    const seatedAt = () =>
      Promise.all(
        ids.map(async (id) => {
          const guest = (await (await request.get(`/api/v1/guests/${id}`)).json()) as { table_id: number | null };
          return guest.table_id;
        }),
      );

    await page.goto("/seating");
    if (view === "plan") await showPlan(page);
    const guestsTab = page.getByRole("tab", { name: new RegExp(`^${ro("Not seated")}`) });
    if (await guestsTab.isVisible()) await guestsTab.click();
    await page.getByRole("searchbox").fill(group);
    const chip = (name: string) => page.locator(".unseated-panel").getByRole("button", { name: `${group} ${name}` });

    await chip("Unu").click();
    const several = seatBar(page).getByRole("button", { name: ro("Pick more guests") });
    await several.click();
    await expect(several).toHaveAttribute("aria-pressed", "true");
    // On a phone's plan the others are on another tab, which opens by itself.
    await chip("Doi").click();
    await chip("Trei").click();
    await expect(seatBar(page)).toContainText("3 invitați aleși");
    await expectNoHorizontalScroll(page);

    await seatBar(page).getByRole("combobox").selectOption(String(table));
    await seatBar(page)
      .getByRole("button", { name: ro("Seat"), exact: true })
      .click();
    await expect.poll(seatedAt).toEqual([table, table, table]);
    await expect(seatBar(page)).toBeHidden();

    await page
      .getByRole("status")
      .getByRole("button", { name: ro("Undo") })
      .click();
    await expect.poll(seatedAt).toEqual([null, null, null]);
  });
