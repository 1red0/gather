import { expect, test, type Page } from "@playwright/test";

import { expectNoHorizontalScroll, ro, uniqueName } from "./helpers";

/** The menu: always there on desktop, behind a button on a phone. */
async function openMenu(page: Page) {
  const button = page.getByRole("button", { name: ro("Open menu") });
  const link = page.getByRole("complementary", { name: ro("Main navigation") }).getByRole("link", { name: ro("Weddings") });
  if (await button.isVisible()) {
    await expect(async () => {
      if (!(await link.isVisible())) await button.click();
      await expect(link).toBeVisible({ timeout: 1000 });
    }).toPass();
  }
  return link;
}

/**
 * Someone who was added to the couple's wedding makes one of their own and
 * goes from one to the other. With an account and a session of their own: a
 * session opens one wedding, and the other tests share theirs.
 */
test("weddings: a member makes their own, switches between the two and deletes it", async ({ page, browser }, testInfo) => {
  const username = `e2e-nunti-${testInfo.project.name}-${testInfo.retry}`;
  const added = await page.request.post("/api/v1/members", { data: { username, role: "viewer", receipts: "none" } });
  expect(added.ok(), await added.text()).toBeTruthy();
  const { member, password } = (await added.json()) as { member: { id: number }; password: string };

  const { viewport, userAgent, hasTouch, isMobile, baseURL } = testInfo.project.use;
  const theirs = await browser.newContext({ viewport, userAgent, hasTouch, isMobile, baseURL, storageState: { cookies: [], origins: [] } });
  const other = await theirs.newPage();
  const signIn = async (secret: string) => {
    await other.goto("/login");
    await other.locator('input[name="username"]').fill(username);
    await other.locator('input[name="password"]').fill(secret);
    await other.locator('button[type="submit"]').click();
  };
  await signIn(password);
  await expect(other).toHaveURL(/\/new-password$/);
  await other.locator('input[name="new_password"]').fill("a password of my own");
  await other.locator('input[name="repeat_password"]').fill("a password of my own");
  await other.locator('button[type="submit"]').click();
  await expect(other).toHaveURL(/\/dashboard$/);

  // The wedding they were added to is the only one, shared with them.
  await (await openMenu(other)).click();
  const shared = other.getByRole("region", { name: ro("Shared with me") }).getByRole("listitem");
  await expect(shared).toHaveCount(1);
  await expect(shared).toContainText(ro("Viewer"));
  await expect(shared).toContainText(ro("Open now"));
  await expect(other.getByRole("region", { name: ro("My events") })).toHaveCount(0);

  const name = uniqueName(testInfo, "Nunta");
  await other.getByRole("button", { name: ro("New wedding") }).click();
  let dialog = other.getByRole("dialog");
  await dialog.getByLabel(ro("Name")).fill(name);
  await dialog.getByLabel(ro("Date")).fill("2099-06-12");
  await expectNoHorizontalScroll(other);
  await dialog.getByRole("button", { name: ro("Create") }).click();

  // Theirs opens: empty, and they may change it.
  await expect(other).toHaveURL(/\/dashboard$/);
  await expect(await openMenu(other)).toContainText(name);
  await other.goto("/guests");
  await expect(other.getByRole("button", { name: ro("Add guest") })).toBeVisible();
  await expect(other.getByText("Maria", { exact: false })).toHaveCount(0);

  // With two weddings, signing in asks which one.
  await theirs.clearCookies();
  await signIn("a password of my own");
  await expect(other).toHaveURL(/\/weddings$/);
  const own = other.getByRole("region", { name: ro("My events") }).getByRole("listitem", { name });
  await own.getByRole("button", { name: ro("Open"), exact: true }).click();
  await expect(other).toHaveURL(/\/dashboard$/);
  await expect(await openMenu(other)).toContainText(name);

  // And back to the couple's, which they only view.
  await other.goto("/weddings");
  await shared.getByRole("button", { name: ro("Open"), exact: true }).click();
  await expect(other).toHaveURL(/\/dashboard$/);
  await other.goto("/guests");
  await expect(other.getByRole("button", { name: ro("Add guest") })).toHaveCount(0);

  await other.goto("/weddings");
  await own.getByRole("button", { name: ro("Delete") }).click();
  dialog = other.getByRole("dialog");
  const confirm = dialog.getByRole("button", { name: ro("Delete for good") });
  await expect(confirm).toBeDisabled();
  await dialog.getByRole("textbox").fill(name);
  await confirm.click();
  await expect(own).toHaveCount(0);
  await theirs.close();
  await page.request.delete(`/api/v1/members/${member.id}`);
});
