/** What is chosen of a list is kept in the address, and what changes in it stays in place, with an Undo. */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { addGuest, ro, uniqueName } from "./helpers";

const rowWith = (page: Page, text: string) => page.locator(".records-table tr[data-record]").filter({ hasText: text });

async function addTask(request: APIRequestContext, title: string, due_date: string | null = null) {
  expect((await request.post("/api/v1/tasks", { data: { title, due_date } })).ok()).toBeTruthy();
}

test("a search, a filter and a sort are there after a reload and after Back", async ({ page, request }, testInfo) => {
  const family = uniqueName(testInfo, "Adresa");
  await addGuest(request, `${family} Unu`, { rsvp_status: "yes" });
  await addGuest(request, `${family} Doi`);
  await page.goto("/guests?rsvp_status=pending&sort=-name");
  await expect(page.getByRole("button", { name: /^Elimină filtrul/ })).toContainText("Fără răspuns");
  await page.getByRole("searchbox").fill(family);
  await expect(rowWith(page, family)).toHaveCount(1);
  await expect(page).toHaveURL(/\/guests\?rsvp_status=pending&sort=-name#search=/);

  await page.reload();
  await expect(page.getByRole("searchbox")).toHaveValue(family);
  await expect(rowWith(page, family)).toHaveCount(1);

  await page.goto("/tasks");
  await page.goBack();
  await expect(page.getByRole("searchbox")).toHaveValue(family);
  await expect(rowWith(page, family)).toHaveCount(1);

  await page.getByRole("searchbox").fill("");
  await page.getByRole("button", { name: ro("Clear filters") }).click();
  await expect(page).toHaveURL(/\/guests\?sort=-name$/);
});

test("a guest answered for under a filter stays in place, and Undo takes the answer back", async ({
  page,
  request,
}, testInfo) => {
  const name = uniqueName(testInfo, "Ramane");
  await addGuest(request, name);
  await page.goto("/guests?rsvp_status=pending");
  await page.getByRole("searchbox").fill(name);
  const answer = page.getByRole("combobox", { name: ro("RSVP for {name}", { name }) });
  await answer.selectOption("yes");
  await expect(page.getByRole("status").filter({ hasText: `${name}: Vin` })).toBeVisible();
  await expect(rowWith(page, name)).toHaveClass(/is-staying/);
  await page.getByRole("button", { name: ro("Undo"), exact: true }).click();
  await expect(answer).toHaveValue("pending");
  await expect(rowWith(page, name)).not.toHaveClass(/is-staying/);

  await answer.selectOption("no");
  await expect(rowWith(page, name)).toHaveClass(/is-staying/);
  await page.getByRole("searchbox").fill(name.slice(0, -1));
  await expect(rowWith(page, name)).toHaveCount(0);
});

test("a ticked task stays crossed out until the finished ones are opened", async ({ page, request }, testInfo) => {
  const marker = uniqueName(testInfo, "Termen");
  await addTask(request, `${marker} florile`, "2020-03-10");
  await addTask(request, `${marker} muzica`, "2099-05-10");
  await page.goto("/tasks");
  await page.getByRole("searchbox").fill(marker);
  const part = (name: string) => page.getByRole("radio", { name });
  await expect(part("De făcut (2)")).toBeChecked();
  await expect(page.locator(".row-heading")).toHaveText(["Întârziate", "Mai 2099"]);

  await rowWith(page, "florile").getByRole("checkbox").check();
  await expect(page.getByRole("status").filter({ hasText: `Gata: ${marker} florile` })).toBeVisible();
  await expect(rowWith(page, "florile")).toHaveClass(/is-done/);
  await expect(part("Întârziate (0)")).toBeVisible();

  await part("Terminate (1)").click();
  await expect(page).toHaveURL(/\/tasks\?show=done#search=/);
  await expect(rowWith(page, marker)).toHaveCount(1);
  await page.getByRole("button", { name: ro("Undo"), exact: true }).click();
  await expect(part("Terminate (0)")).toBeVisible();
  await part("De făcut (2)").click();
  await expect(rowWith(page, marker)).toHaveCount(2);
});
