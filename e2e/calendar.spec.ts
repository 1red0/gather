import { expect, test } from "@playwright/test";

import { daysFromNow } from "./mock-data";
import { expectNoHorizontalScroll, openDialog, ro, uniqueName } from "./helpers";

test("calendar: a day shows its tasks, which are added, ticked and opened there", async ({
  page,
  request,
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

  // Hidden with its kind, and back.
  const kind = page
    .getByRole("group", { name: ro("Show in the calendar") })
    .getByRole("button", { name: ro("To-do"), exact: true });
  await kind.click();
  await expect(row).toBeHidden();
  await kind.click();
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
  for (let clicks = 0; clicks < 60 && !(await day(from).isVisible()); clicks++)
    await page.getByRole("button", { name: ro("Next month") }).click();
  const chip = (date: string) => day(date).getByRole("button", { name: title });
  await chip(from).dragTo(day(to));
  await expect(chip(to)).toBeVisible();
  expect(await dueDate()).toBe(to);
  await page.getByRole("button", { name: ro("Undo"), exact: true }).click();
  await expect(chip(from)).toBeVisible();
  expect(await dueDate()).toBe(from);
});
