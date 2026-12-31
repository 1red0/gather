import { expect, type Page, test } from "@playwright/test";

import {
  expectNoHorizontalScroll,
  inviteLink,
  joinWedding,
  otherBrowser,
  OWN_PASSWORD,
  pickAction,
  popupsClosed,
  ro,
  uniqueName,
} from "./helpers";
import { E2E_USER } from "./user";

/** Removes someone from the wedding on the Members page. */
async function removeMember(page: Page, username: string) {
  const row = page.getByRole("listitem", { name: username });
  await row.getByRole("button", { name: ro("Stop their access") }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: ro("Stop their access") })
    .click();
  await expect(row).toHaveCount(0);
}

/** The admin makes a link; someone opens it, makes an account and is in the wedding. */
test("members: someone joins with an invite link", async ({ page, browser }, testInfo) => {
  const username = `e2e-membru-${testInfo.project.name}-${testInfo.retry}`;
  await page.goto("/members");
  // Adding by username is only for the master account.
  await expect(page.getByRole("button", { name: ro("Invite by link") })).toBeVisible();
  await expect(page.getByRole("button", { name: ro("Add member") })).toHaveCount(0);
  await page.getByRole("button", { name: ro("Invite by link") }).click();
  const dialog = page.getByRole("dialog");
  const forWhom = `Nașa ${testInfo.project.name}`;
  await dialog.getByLabel(ro("Who is it for? (optional)")).fill(forWhom);
  await dialog.getByLabel(ro("Role")).selectOption("editor");
  // An editor usually sees the budget; this one doesn't.
  await expect(dialog.getByLabel(ro("Can see the budget and gifts"))).toBeChecked();
  await dialog.getByLabel(ro("Can see the budget and gifts")).uncheck();
  await dialog.getByLabel(ro("Can see receipts")).check();
  await expectNoHorizontalScroll(page);
  await dialog.getByRole("button", { name: ro("Make the link") }).click();
  const link = await dialog.getByRole("textbox", { name: ro("Invite link") }).inputValue();
  expect(link).toMatch(/\/invite\/[\w-]{43}$/);

  const theirs = await otherBrowser(browser, testInfo);
  const other = await theirs.newPage();
  await other.goto(link);
  await expectNoHorizontalScroll(other);
  await expect(
    other.getByText(ro("{name} invites you to help plan this wedding.", { name: E2E_USER.username })),
  ).toBeVisible();
  await expect(page.getByText(forWhom)).toBeVisible();
  // By way of the sign-in page: the invitation isn't lost between the two.
  await other.getByRole("link", { name: ro("I already have an account") }).click();
  await expect(other).toHaveURL(/\/login\?next=/);
  await other
    .getByRole("link", { name: ro("Create an account") })
    .filter({ visible: true })
    .click();
  await expect(other).toHaveURL(/\/sign-up\?next=/);
  const form = other.locator("form").filter({ visible: true });
  await form.getByLabel(ro("Username")).fill(username);
  await form.getByLabel(ro("Email")).fill(`${username}@example.com`);
  await form.locator('input[name="password"]').fill(OWN_PASSWORD);
  await form.getByLabel(ro("Repeat the password")).fill(OWN_PASSWORD);
  await form.getByRole("button", { name: ro("Create account") }).click();
  await expect(other).toHaveURL(/\/dashboard$/);
  // An editor has no Members page.
  await other.goto("/members");
  await expect(other.getByRole("heading", { name: ro("Only for admins") })).toBeVisible();

  // Opened again: they are in already, and signed out they are asked to sign in.
  await other.goto(link);
  await expect(other.getByRole("heading", { name: ro("You are already in this wedding") })).toBeVisible();
  await expect(other.getByRole("link", { name: ro("Go to your weddings") })).toBeVisible();
  await expectNoHorizontalScroll(other);
  const signedOut = await otherBrowser(browser, testInfo);
  const stranger = await signedOut.newPage();
  await stranger.goto(link);
  await expect(stranger.getByRole("link", { name: ro("Sign in") })).toBeVisible();
  await signedOut.close();

  await page.reload();
  const row = page.getByRole("listitem", { name: username });
  await expect(row.getByLabel(ro("Role"))).toHaveValue("editor");
  await expect(row.getByLabel(ro("Can see receipts"))).toBeChecked();
  await expect(row.getByLabel(ro("Can see the budget and gifts"))).not.toBeChecked();
  await removeMember(page, username);

  // The link worked once.
  await other.goto(link);
  await expect(other.getByRole("heading", { name: ro("This link doesn't work") })).toBeVisible();
  await theirs.close();
});

test("members: someone who has an account joins by signing in", async ({ page, browser }, testInfo) => {
  const username = `e2e-revine-${testInfo.project.name}-${testInfo.retry}`;
  const theirs = await otherBrowser(browser, testInfo);
  expect(
    (
      await theirs.request.post("/api/auth/sign-up", {
        data: { username, email: `${username}@example.com`, password: OWN_PASSWORD },
      })
    ).ok(),
  ).toBeTruthy();
  await theirs.clearCookies();
  const other = await theirs.newPage();
  await other.goto(await inviteLink(page.request));
  await other.getByRole("link", { name: ro("I already have an account") }).click();
  await other.locator('input[name="username"]').filter({ visible: true }).fill(username);
  await other.locator('input[name="password"]').filter({ visible: true }).fill(OWN_PASSWORD);
  await other.locator('button[type="submit"]').filter({ visible: true }).click();
  await expect(other).toHaveURL(/\/dashboard$/);
  await theirs.close();
  await page.goto("/members");
  await expect(page.getByRole("listitem", { name: username }).getByLabel(ro("Role"))).toHaveValue("viewer");
  await removeMember(page, username);
});

test("members: an invitation nobody used is cancelled", async ({ page, browser }, testInfo) => {
  // In a wedding of its own, so its list holds this one only.
  const { context } = await joinWedding(
    browser,
    testInfo,
    page.request,
    `e2e-anulat-${testInfo.project.name}-${testInfo.retry}`,
  );
  expect(
    (await context.request.post("/api/v1/weddings", { data: { name: "Nunta anulată", date: null } })).ok(),
  ).toBeTruthy();
  const link = await inviteLink(context.request, "admin");
  const theirs = await context.newPage();
  // Opening your own link doesn't use it up.
  await theirs.goto(link);
  await expect(theirs.getByRole("link", { name: ro("Go to your weddings") })).toBeVisible();

  await theirs.goto("/members");
  const waiting = theirs.getByRole("region", { name: ro("Invitations not used yet") });
  await expect(waiting.getByRole("listitem")).toHaveCount(1);
  await expectNoHorizontalScroll(theirs);
  await waiting.getByRole("button", { name: ro("Cancel the invitation") }).click();
  const question = theirs.getByRole("dialog");
  await expect(question.getByRole("button", { name: ro("Keep the invitation") })).toBeVisible();
  await question.getByRole("button", { name: ro("Stop the link") }).click();
  await expect(waiting).toHaveCount(0);
  await popupsClosed(theirs);
  await theirs.goto(link);
  await expect(theirs.getByRole("heading", { name: ro("This link doesn't work") })).toBeVisible();
  await context.close();
});

/** With two accounts and a wedding of their own: the one the other tests share keeps its owner. */
test("members: the owner hands the wedding over and leaves it", async ({ page, browser }, testInfo) => {
  const suffix = `${testInfo.project.name}-${testInfo.retry}`;
  const before = await joinWedding(browser, testInfo, page.request, `e2e-veche-${suffix}`);
  const name = `Nunta ${suffix}`;
  const { id } = (await (
    await before.context.request.post("/api/v1/weddings", { data: { name, date: null } })
  ).json()) as { id: number };
  // Making the wedding opened it, so this link is to it.
  const next = await joinWedding(browser, testInfo, before.context.request, `e2e-noua-${suffix}`);

  const theirs = await before.context.newPage();
  await theirs.goto("/members");
  const row = theirs.getByRole("listitem", { name: next.username });
  await row.getByRole("button", { name: ro("Make them the owner") }).click();
  await expectNoHorizontalScroll(theirs);
  await theirs
    .getByRole("dialog")
    .getByRole("button", { name: ro("Make them the owner"), exact: true })
    .click();
  await expect(row.getByText(ro("Owner"), { exact: true })).toBeVisible();
  await expect(theirs.getByRole("button", { name: ro("Make them the owner") })).toHaveCount(0);
  await popupsClosed(theirs);

  await theirs.goto("/weddings");
  const wedding = theirs.getByRole("region", { name: ro("Other people's weddings") }).getByRole("listitem", { name });
  await pickAction(wedding, name, ro("Leave"));
  await theirs
    .getByRole("dialog")
    .getByRole("button", { name: ro("Leave") })
    .click();
  await expect(wedding).toHaveCount(0);

  expect((await next.context.request.delete(`/api/v1/weddings/${id}`, { data: { name } })).ok()).toBeTruthy();
  await before.context.close();
  await next.context.close();
  await page.request.delete(`/api/v1/members/${before.id}`);
});

test("members: someone who may not see the budget finds no amount anywhere", async ({
  page,
  request,
  browser,
}, testInfo) => {
  const item = uniqueName(testInfo, "Costum");
  const made = await request.post("/api/v1/other-expenses", { data: { name: item, category: "rings", price: 7311 } });
  expect(made.ok(), await made.text()).toBeTruthy();
  const username = `e2e-fara-buget-${testInfo.project.name}-${testInfo.retry}`;
  // The invitation is a viewer's, without the budget.
  const { context } = await joinWedding(browser, testInfo, request, username);
  const theirs = await context.newPage();

  await theirs.goto("/other-expenses");
  const row = theirs.getByRole("row").filter({ hasText: item });
  await expect(row).toBeVisible();
  await expect(row).not.toContainText("7.311");
  await expect(theirs.getByRole("columnheader", { name: ro("Price") })).toHaveCount(0);
  await row.getByRole("button", { name: ro("Details") }).click();
  const dialog = theirs.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: item })).toBeVisible();
  await expect(dialog.getByRole("term").filter({ hasText: ro("Price") })).toHaveCount(0);
  await theirs.goto("/dashboard");
  await expect(theirs.getByRole("heading", { name: ro("Coming up") })).toBeVisible();
  await expect(theirs.locator('a[href="/expenses"]')).toHaveCount(0);
  await theirs.goto("/expenses");
  await expect(theirs.getByRole("heading", { name: ro("You don't see the budget") })).toBeVisible();
  await expectNoHorizontalScroll(theirs);

  // The admin shows it to them.
  await page.goto("/members");
  const member = page.getByRole("listitem", { name: username });
  const seesBudget = member.getByLabel(ro("Can see the budget and gifts"));
  // It is ticked once it is saved, so check(), which wants it at once, would fail.
  await seesBudget.click();
  await expect(seesBudget).toBeChecked();
  await expect(page.getByText(ro("Permissions of {name} changed.", { name: username }))).toBeVisible();
  await theirs.goto("/other-expenses");
  await expect(theirs.getByRole("row").filter({ hasText: item })).toContainText("7.311");
  await context.close();
  await removeMember(page, username);
});
