import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, ro } from "./helpers";

/** The admin adds someone, who signs in with the temporary password and chooses their own; then they are removed, and added again with the account they have. */
test("members: a new person joins with a temporary password", async ({ page, browser }, testInfo) => {
  const username = `e2e-membru-${testInfo.project.name}-${testInfo.retry}`;
  await page.goto("/members");
  await page.getByRole("button", { name: ro("Add member") }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel(ro("Username")).fill(username);
  await dialog.getByLabel(ro("Role")).selectOption("editor");
  await dialog.getByLabel(ro("Can see receipts")).check();
  await expectNoHorizontalScroll(page);
  await dialog.getByRole("button", { name: ro("Add member") }).click();

  const message = await page.getByRole("textbox", { name: ro("Message to send") }).inputValue();
  expect(message).toContain(username);
  const password = /(\w{4}-){3}\w{4}/.exec(message)![0];
  await page.getByRole("dialog").getByRole("button", { name: ro("Close dialog") }).click();
  const row = page.getByRole("listitem", { name: username });
  await expect(row.getByLabel(ro("Role"))).toHaveValue("editor");
  await expect(row.getByLabel(ro("Can see receipts"))).toBeChecked();

  const { viewport, userAgent, hasTouch, isMobile, baseURL } = testInfo.project.use;
  const theirs = await browser.newContext({ viewport, userAgent, hasTouch, isMobile, baseURL, storageState: { cookies: [], origins: [] } });
  const other = await theirs.newPage();
  await other.goto("/login");
  await other.locator('input[name="username"]').fill(username);
  await other.locator('input[name="password"]').fill(password);
  await other.locator('button[type="submit"]').click();
  await expect(other).toHaveURL(/\/new-password$/);
  // The rest of the app sends them back here.
  await other.goto("/guests");
  await expect(other).toHaveURL(/\/new-password$/);
  await other.locator('input[name="new_password"]').fill("a password of my own");
  await other.locator('input[name="repeat_password"]').fill("a password of my own");
  await other.locator('button[type="submit"]').click();
  await expect(other).toHaveURL(/\/dashboard$/);
  // An editor has no Members page.
  await other.goto("/members");
  await expect(other.getByRole("heading", { name: ro("Only for admins") })).toBeVisible();
  // With a wedding of their own, their account outlives being removed from this one.
  expect((await other.request.post("/api/v1/weddings", { data: { name: username, date: null } })).ok()).toBeTruthy();

  const remove = async () => {
    await row.getByRole("button", { name: ro("Remove from the wedding") }).click();
    await page.getByRole("dialog").getByRole("button", { name: ro("Remove from the wedding") }).click();
    await expect(row).toHaveCount(0);
  };
  await remove();

  await page.getByRole("button", { name: ro("Add member") }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel(ro("Username")).fill(username);
  await dialog.getByRole("button", { name: ro("Add member") }).click();
  await expect(dialog.getByRole("status")).toContainText(username);
  await expectNoHorizontalScroll(page);
  await dialog.getByRole("button", { name: ro("Yes, add them") }).click();
  // No password to pass on: they have theirs.
  await expect(dialog).toHaveCount(0);
  await expect(row.getByLabel(ro("Role"))).toHaveValue("viewer");
  await other.goto("/weddings");
  await expect(other.getByRole("region", { name: ro("Shared with me") }).getByRole("listitem")).toHaveCount(1);
  await theirs.close();
  await remove();
});

/** With two accounts and a wedding of their own: the one the other tests share keeps its owner. */
test("members: the owner hands the wedding over and leaves it", async ({ page, browser }, testInfo) => {
  const { viewport, userAgent, hasTouch, isMobile, baseURL } = testInfo.project.use;
  const own = "a password of my own";
  const join = async (username: string) => {
    const added = await page.request.post("/api/v1/members", { data: { username, role: "viewer", receipts: "none" } });
    const { member, password } = (await added.json()) as { member: { id: number }; password: string };
    const context = await browser.newContext({ viewport, userAgent, hasTouch, isMobile, baseURL, storageState: { cookies: [], origins: [] } });
    expect((await context.request.post("/api/auth/login", { data: { username, password } })).ok()).toBeTruthy();
    expect((await context.request.put("/api/auth/password", { data: { new_password: own } })).ok()).toBeTruthy();
    return { id: member.id, username, context };
  };
  const suffix = `${testInfo.project.name}-${testInfo.retry}`;
  const [before, next] = [await join(`e2e-veche-${suffix}`), await join(`e2e-noua-${suffix}`)];
  const name = `Nunta ${suffix}`;
  const { id } = (await (await before.context.request.post("/api/v1/weddings", { data: { name, date: null } })).json()) as { id: number };
  expect((await before.context.request.post("/api/v1/members", { data: { username: next.username, role: "viewer", existing_account: true } })).ok()).toBeTruthy();

  const theirs = await before.context.newPage();
  await theirs.goto("/members");
  const row = theirs.getByRole("listitem", { name: next.username });
  await row.getByRole("button", { name: ro("Hand over the wedding") }).click();
  await expectNoHorizontalScroll(theirs);
  await theirs.getByRole("dialog").getByRole("button", { name: ro("Hand over"), exact: true }).click();
  await expect(row.getByText(ro("Owner"), { exact: true })).toBeVisible();
  await expect(theirs.getByRole("button", { name: ro("Hand over the wedding") })).toHaveCount(0);

  await theirs.goto("/weddings");
  const wedding = theirs.getByRole("region", { name: ro("Shared with me") }).getByRole("listitem", { name });
  await wedding.getByRole("button", { name: ro("Leave") }).click();
  await theirs.getByRole("dialog").getByRole("button", { name: ro("Leave") }).click();
  await expect(wedding).toHaveCount(0);

  expect((await next.context.request.delete(`/api/v1/weddings/${id}`, { data: { name } })).ok()).toBeTruthy();
  for (const { id: account, context } of [before, next]) {
    await context.close();
    await page.request.delete(`/api/v1/members/${account}`);
  }
});
