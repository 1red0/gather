import { expect, test, type Page } from "@playwright/test";

import { daysFromNow } from "./mock-data";
import { expectNoHorizontalScroll, openDialog, ro, uniqueName } from "./helpers";

/** Types the day in the date field, again until the page has woken up and picked it. */
async function goToDate(page: Page, date: string) {
  await expect(async () => {
    await page.getByLabel(ro("Go to date")).fill(date);
    await expect(page.locator(`[data-day="${date}"]`)).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass();
}

test("calendar: a day shows its tasks, which are added, ticked and opened there", async ({
  page,
  request,
  isMobile,
}, testInfo) => {
  const title = uniqueName(testInfo, "Proba rochiei");
  await page.goto("/calendar");
  const agenda = page.locator(".calendar-agenda");

  // Picking today offers today for the new task.
  await expect(async () => {
    await page.getByRole("button", { name: ro("Today"), exact: true }).click();
    await expect(page.locator(".calendar-day[aria-current=date]")).toHaveAttribute("aria-pressed", "true", {
      timeout: 1000,
    });
  }).toPass();
  const dialog = page.getByRole("dialog");
  await openDialog(agenda.getByRole("button", { name: ro("Add task") }), dialog);
  await expect(dialog.getByLabel(ro("Due date"))).not.toHaveValue("");
  await dialog.getByLabel(`${ro("Task")} *`).fill(title);
  await dialog.locator("button[type=submit]").click();
  await expect(dialog).toBeHidden();

  const row = agenda.getByRole("listitem").filter({ hasText: title });
  await expect(row).toBeVisible();
  await row.getByRole("checkbox").check();
  await expect(row).toHaveClass(/is-done/);
  await expect
    .poll(async () => {
      const tasks = (await (await request.get("/api/v1/tasks?limit=1000")).json()) as Array<{
        title: string;
        done: boolean;
      }>;
      return tasks.find((task) => task.title === title)?.done;
    })
    .toBe(true);

  // Hidden with its kind, and back. On phones the kinds are folded away.
  if (isMobile) await page.getByRole("button", { name: ro("What to show") }).click();
  const kind = page
    .getByRole("group", { name: ro("Show in the calendar") })
    .getByRole("button", { name: ro("To-do"), exact: true });
  await kind.click();
  await expect(row).toBeHidden();
  await agenda.getByRole("button", { name: ro("Show"), exact: true }).click();
  await expect(row).toBeVisible();
  await expect(kind).toHaveAttribute("aria-pressed", "true");
  await openDialog(row.getByRole("button"), dialog);
  await expect(dialog.getByLabel(`${ro("Task")} *`)).toHaveValue(title);
  await expectNoHorizontalScroll(page);
});

test("calendar: a task dragged to another day moves there, and Undo brings it back", async ({
  page,
  request,
  isMobile,
}, testInfo) => {
  test.skip(isMobile, "Phones show dots; a task's date is changed in its form.");
  const title = uniqueName(testInfo, "Florile");
  // A month of its own, far from what other tests add.
  const from = `${Number(daysFromNow(0).slice(0, 4)) + 3}-02-09`;
  const to = from.replace("-09", "-11");
  const made = await request.post("/api/v1/tasks", { data: { title, due_date: from } });
  const { id } = (await made.json()) as { id: number };
  const dueDate = async () =>
    ((await (await request.get(`/api/v1/tasks/${id}`)).json()) as { due_date: string }).due_date;

  await page.goto("/calendar");
  await expect(page.locator(".calendar-grid")).toBeVisible();
  const day = (date: string) => page.locator(`td:has([data-day="${date}"])`);
  await goToDate(page, from);
  const chip = (date: string) => day(date).getByRole("button", { name: title });
  await chip(from).dragTo(day(to));
  await expect(chip(to)).toBeVisible();
  expect(await dueDate()).toBe(to);
  await page.getByRole("button", { name: ro("Undo"), exact: true }).click();
  await expect(chip(from)).toBeVisible();
  expect(await dueDate()).toBe(from);
});

test("calendar: the date field goes straight to a day years away, and the arrows go on from there", async ({
  page,
}) => {
  await page.goto("/calendar");
  const year = Number(daysFromNow(0).slice(0, 4)) + 4;
  await goToDate(page, `${year}-06-15`);
  await page.getByRole("button", { name: ro("Next month") }).click();
  await expect(page.locator(`[data-day="${year}-07-31"]`)).toBeVisible();
  await expect(page.getByLabel(ro("Go to date"))).toHaveValue(`${year}-07-01`);
  await expectNoHorizontalScroll(page);
});

test("calendar: a task held over the arrow goes to the next month", async ({ page, request, isMobile }, testInfo) => {
  test.skip(isMobile, "Phones show dots; a task's date is changed in its form.");
  const title = uniqueName(testInfo, "Meniul");
  const year = Number(daysFromNow(0).slice(0, 4)) + 5;
  const made = await request.post("/api/v1/tasks", { data: { title, due_date: `${year}-04-14` } });
  const { id } = (await made.json()) as { id: number };
  await page.goto("/calendar");
  await goToDate(page, `${year}-04-14`);
  await page.locator(`td:has([data-day="${year}-04-14"])`).getByRole("button", { name: title }).hover();
  await page.mouse.down();
  await page.getByRole("button", { name: ro("Next month") }).hover();
  const target = page.locator(`td:not(.is-outside):has([data-day="${year}-05-20"])`);
  await expect(target).toBeVisible();
  await target.hover();
  await target.hover();
  await page.mouse.up();
  await expect(target.getByRole("button", { name: title })).toBeVisible();
  const task = (await (await request.get(`/api/v1/tasks/${id}`)).json()) as { due_date: string };
  expect(task.due_date).toBe(`${year}-05-20`);
});

test("calendar: on a phone, a picked day's list comes into view and a day says what is on it", async ({
  page,
  request,
  isMobile,
}, testInfo) => {
  test.skip(!isMobile, "Beside the month on wide screens.");
  const title = uniqueName(testInfo, "Invitatiile");
  const day = `${Number(daysFromNow(0).slice(0, 4)) + 6}-03-05`;
  await request.post("/api/v1/tasks", { data: { title, due_date: day } });
  await page.goto("/calendar");
  await goToDate(page, day);
  await expect(page.locator(".calendar-agenda").locator("strong", { hasText: title })).toBeInViewport();
});

test("a member follows the wedding from their own calendar", async ({ page, request }) => {
  await page.goto("/calendar");
  const open = page.getByRole("button", { name: ro("In your calendar") });
  const dialog = page.getByRole("dialog", { name: ro("In your calendar") });
  await expect(async () => {
    await open.click();
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  await dialog.getByRole("button", { name: new RegExp(`^(${ro("Make the link")}|${ro("Make a new link")})$`) }).click();
  const url = await dialog.getByLabel(ro("Calendar link")).inputValue();
  await expect(dialog.getByRole("link", { name: ro("Open in the calendar") })).toHaveAttribute(
    "href",
    url.replace(/^https?:/, "webcal:"),
  );
  await expectNoHorizontalScroll(page);
  const file = await request.get(url);
  expect(file.headers()["content-type"]).toContain("text/calendar");
  expect(await file.text()).toContain("BEGIN:VCALENDAR");
});
