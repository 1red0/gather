/** Working without a mouse: focus stays where it was, and what the arrows, Escape and Ctrl+Z do. */
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

import { addGuest, ro, uniqueName } from "./helpers";

test.skip(({ isMobile }) => isMobile, "a phone has no keyboard to move with");

async function addTasks(request: APIRequestContext, title: string, count: number) {
  for (let n = 1; n <= count; n++) {
    const response = await request.post("/api/v1/tasks", { data: { title: `${title} ${n}` } });
    expect(response.ok(), await response.text()).toBeTruthy();
  }
}

/** The tasks of one test, by searching for their title. */
async function openTasks(page: Page, title: string, count: number) {
  await page.goto("/tasks");
  await page.getByRole("searchbox").fill(title);
  await expect(page.locator("tbody tr")).toHaveCount(count);
}

const action = (page: Page, text: string, title: string) =>
  page.getByRole("button", { name: `${ro(text)}: ${title}`, exact: true });

test("after saving, ticking and deleting, focus stays in the list", async ({ page, request }, testInfo) => {
  const title = uniqueName(testInfo, "Florărie");
  await addTasks(request, title, 3);
  await openTasks(page, title, 3);

  await action(page, "Edit", `${title} 2`).press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(ro("Notes")).fill("Sună marți");
  await dialog.getByRole("button", { name: ro("Save changes") }).press("Enter");
  await expect(dialog).toBeHidden();
  await expect(action(page, "Edit", `${title} 2`)).toBeFocused();

  const tick = page
    .getByRole("row")
    .filter({ hasText: `${title} 2` })
    .getByRole("checkbox");
  await tick.press("Space");
  await expect(tick).toBeChecked();
  await page.waitForLoadState("networkidle");
  await expect(tick).toBeFocused();

  await action(page, "Delete", `${title} 1`).press("Enter");
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await expect(
    page
      .locator("tbody tr")
      .first()
      .getByRole("button", { name: ro("Delete") }),
  ).toBeFocused();
});

test("Ctrl+Z takes back a delete, and its message waits for the keyboard", async ({ page, request }, testInfo) => {
  const title = uniqueName(testInfo, "Tort");
  await addTasks(request, title, 2);
  await page.clock.install();
  await openTasks(page, title, 2);
  await action(page, "Delete", `${title} 1`).press("Enter");
  const undo = page.getByRole("status").getByRole("button", { name: ro("Undo") });
  await expect(undo).toBeVisible();
  await page.clock.runFor(15_000);
  await expect(undo).toBeVisible();
  await undo.focus();
  await page.clock.runFor(60_000);
  await expect(undo).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await expect(undo).toBeHidden();
});

test("a question starts on Cancel and is read out with its text", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Viorel");
  await addGuest(request, name);
  await page.goto("/guests");
  await page.getByRole("searchbox").fill(name);
  await action(page, "Delete", name).press("Enter");
  const question = page.getByRole("dialog", { name: ro("Delete {name}?", { name }) });
  await expect(question.getByRole("button", { name: ro("Cancel"), exact: true })).toBeFocused();
  await expect(question).toHaveAccessibleDescription(/\S/);
  await page.keyboard.press("Escape");
  await expect(action(page, "Delete", name)).toBeFocused();
});

test("a guest is seated with the keyboard alone", async ({ page, request }, testInfo) => {
  const family = uniqueName(testInfo, "Rusu");
  for (const first of ["Ana", "Barbu"]) await addGuest(request, `${first} ${family}`, { rsvp_status: "yes" });
  const table = await request.post("/api/v1/tables", { data: { name: family, table_type: "guests", capacity: 8 } });
  const { id } = (await table.json()) as { id: number };
  await page.goto("/seating");
  await page.getByRole("searchbox").fill(family);
  const guest = (first: string) => page.getByRole("button", { name: new RegExp(`^${first} ${family}`) });
  const picker = page.getByRole("combobox", { name: ro("Table for {name}", { name: `Ana ${family}` }) });

  await guest("Ana").press("Enter");
  await expect(picker).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(picker).toBeHidden();
  await expect(guest("Ana")).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(picker).toBeFocused();
  await expect(page.getByRole("button", { name: new RegExp(`^${ro("Seat here")}: .*${family}`) })).toBeVisible();
  await picker.selectOption(String(id));
  await page.getByRole("button", { name: ro("Seat"), exact: true }).press("Enter");
  await expect(guest("Barbu")).toBeFocused();
  await expect(page.getByRole("heading", { name: new RegExp(family) })).toBeVisible();
});

test("the arrows move between choices that are one stop for Tab", async ({ page }) => {
  await page.goto("/seating");
  const views = page.getByRole("radiogroup", { name: ro("Show tables as") });
  const [list, plan] = [ro("Table list"), ro("Room plan")].map((name) => views.getByRole("radio", { name }));
  await list!.click();
  await page.keyboard.press("ArrowRight");
  await expect(plan!).toBeFocused();
  await expect(plan!).toBeChecked();
  await expect(list!).toHaveAttribute("tabindex", "-1");
  await page.keyboard.press("ArrowRight");
  await expect(list!).toBeChecked();
});
