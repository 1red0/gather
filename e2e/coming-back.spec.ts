/** An open page brings itself up to date when the person comes back to it. */
import { expect, type Page, test } from "@playwright/test";

import { addGuest, joinWedding, openDialog, ro, uniqueName } from "./helpers";

/** Playwright's pages never lose the focus, so they are told that it came back. */
const comeBack = (page: Page) => page.evaluate(() => void window.dispatchEvent(new Event("focus")));

test("what the other one added shows on return, and a form that is open isn't touched", async ({
  page,
  request,
}, testInfo) => {
  await page.goto("/guests");
  const search = page.getByRole("searchbox");
  const name = uniqueName(testInfo, "Revenit");
  await search.fill(name);
  await expect(page.getByText(name)).toBeHidden();
  await addGuest(request, name);

  const form = page.getByRole("dialog", { name: ro("Add guest") });
  await openDialog(page.getByRole("button", { name: ro("Add guest") }), form);
  await form.getByLabel(ro("Full name")).fill("Pe jumătate scris");
  const asked: string[] = [];
  // The menu's links fetch their pages ahead whenever there is time: only the wedding's data counts.
  page.on("request", (sent) => sent.url().includes("/api/v1/") && asked.push(sent.url()));
  await comeBack(page);
  await page.waitForTimeout(500);
  expect(asked).toEqual([]);
  await expect(form.getByLabel(ro("Full name"))).toHaveValue("Pe jumătate scris");

  page.once("dialog", (question) => void question.accept());
  await form.getByRole("button", { name: ro("Cancel") }).click();
  // It was only put off, and what was searched for stays.
  await expect(page.getByText(name).first()).toBeVisible();
  await expect(search).toHaveValue(name);
});

test("the event page shows a new time on return, unless it has changes of its own", async ({
  browser,
  request,
}, testInfo) => {
  // A wedding of its own: the other tests read the couple's.
  const { id, context } = await joinWedding(
    browser,
    testInfo,
    request,
    `e2e-inapoi-${testInfo.project.name}-${testInfo.retry}`,
  );
  expect((await context.request.post("/api/v1/weddings", { data: { name: "Nunta mea" } })).ok()).toBeTruthy();
  const save = async (event_time: string) =>
    expect((await context.request.put("/api/v1/event", { data: { event_time } })).ok()).toBeTruthy();
  await save("15:00");
  const page = await context.newPage();
  await page.goto("/event");
  const time = page.getByLabel(ro("Time"), { exact: true }).first();
  await expect(time).toHaveValue("15:00");
  await save("16:20");
  await comeBack(page);
  await expect(time).toHaveValue("16:20");

  await time.fill("17:35");
  await save("18:00");
  await page.waitForTimeout(3000);
  await comeBack(page);
  await page.waitForTimeout(500);
  await expect(time).toHaveValue("17:35");
  await context.close();
  await request.delete(`/api/v1/members/${id}`);
});
