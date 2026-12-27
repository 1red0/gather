import { type Browser, expect, test, type TestInfo } from "@playwright/test";

import { expectNoHorizontalScroll, openMenu, otherBrowser, OWN_PASSWORD, pickAction, ro, uniqueName } from "./helpers";
import { E2E_MASTER } from "./user";

/** With a session of its own: the other tests share theirs, and one session opens one wedding. */
async function signInAsMaster(browser: Browser, testInfo: TestInfo) {
  const context = await otherBrowser(browser, testInfo);
  const page = await context.newPage();
  await page.goto("/login");
  await page.locator('input[name="username"]').fill(E2E_MASTER.username);
  await page.locator('input[name="password"]').fill(E2E_MASTER.password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/(weddings|dashboard)$/);
  return { context, page };
}

test("master account: opens a wedding it isn't part of, makes an account, lets it into a wedding, blocks it and deletes it", async ({ browser }, testInfo) => {
  const { context, page } = await signInAsMaster(browser, testInfo);
  await page.goto("/weddings");
  const couples = page.getByRole("region", { name: ro("All the others") }).getByRole("listitem").filter({ has: page.getByText(/: e2e$/) }).first();
  await expect(couples).toBeVisible();
  await expectNoHorizontalScroll(page);
  await couples.getByRole("button", { name: ro("Open"), exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/guests");
  await expect(page.getByRole("button", { name: ro("Add guest") })).toBeVisible();

  // A page of its own, in the menu.
  await (await openMenu(page)).getByRole("link", { name: ro("All accounts") }).click();
  await expect(page).toHaveURL(/\/accounts$/);
  const username = `e2e-cont-${testInfo.project.name}-${testInfo.retry}`;
  await page.getByRole("button", { name: ro("New account") }).click();
  await page.getByRole("dialog").getByLabel(ro("Username")).fill(username);
  await page.getByRole("dialog").getByRole("button", { name: ro("Create") }).click();
  const message = page.getByRole("textbox", { name: ro("Message to send") });
  await expect(message).toHaveValue(new RegExp(username));
  const password = /(\w{4}-){3}\w{4}/.exec(await message.inputValue())![0];
  await page.getByRole("dialog").getByRole("button", { name: ro("Close dialog") }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const row = page.getByRole("listitem", { name: username });
  await expect(row).toContainText(ro("In no wedding"));
  await pickAction(row, username, ro("Add an email"));
  await page.getByRole("dialog").getByLabel(ro("Email")).fill(`${username}@example.com`);
  await page.getByRole("dialog").getByRole("button", { name: ro("Save"), exact: true }).click();
  await expect(row).toContainText(`${username}@example.com`);
  await expectNoHorizontalScroll(page);

  await pickAction(row, username, ro("Access to weddings"));
  const access = page.getByRole("dialog");
  await access.getByRole("combobox").first().selectOption("editor");
  await expect(row).toContainText(ro("Editor"));
  await expectNoHorizontalScroll(page);
  await access.getByRole("button", { name: ro("Done") }).click();

  const theirs = await otherBrowser(browser, testInfo);
  const other = await theirs.newPage();
  await other.goto("/login");
  await other.locator('input[name="username"]').fill(username);
  await other.locator('input[name="password"]').fill(password);
  await other.locator('button[type="submit"]').click();
  await expect(other).toHaveURL(/\/new-password$/);
  // The rest of the app sends them back here.
  await other.goto("/guests");
  await expect(other).toHaveURL(/\/new-password$/);
  await other.locator('input[name="new_password"]').fill(OWN_PASSWORD);
  await other.locator('input[name="repeat_password"]').fill(OWN_PASSWORD);
  await other.locator('button[type="submit"]').click();
  await expect(other).toHaveURL(/\/dashboard$/);

  await page.getByRole("searchbox", { name: ro("Search accounts") }).fill(username);
  await expect(page.getByRole("listitem", { name: E2E_MASTER.username })).toHaveCount(0);

  // Blocked, they are out at once and can't sign in; unblocked, they can.
  await pickAction(row, username, ro("Block the account"));
  await page.getByRole("dialog").getByRole("button", { name: ro("Block the account") }).click();
  await expect(row).toContainText(ro("Blocked"));
  await expectNoHorizontalScroll(page);
  await other.goto("/guests");
  await expect(other).toHaveURL(/\/login/);
  const signIn = async () => {
    await other.locator('input[name="username"]').fill(username);
    await other.locator('input[name="password"]').fill(OWN_PASSWORD);
    await other.locator('button[type="submit"]').click();
  };
  await signIn();
  await expect(other.getByText(ro("This account is blocked. Ask whoever runs the app."))).toBeVisible();
  await pickAction(row, username, ro("Unblock the account"));
  await expect(row).not.toContainText(ro("Blocked"));
  await signIn();
  await expect(other).not.toHaveURL(/\/login/);
  await theirs.close();

  await pickAction(row, username, ro("Delete the account"));
  await page.getByRole("dialog").getByRole("button", { name: ro("Delete the account") }).click();
  await expect(row).toHaveCount(0);
  await context.close();
});

test("master account: changes a wedding's storage and the contact in the privacy notice", async ({ browser }, testInfo) => {
  const { context, page } = await signInAsMaster(browser, testInfo);

  // The storage of a wedding of this test's own.
  const name = uniqueName(testInfo, "Spațiu");
  const made = await page.request.post("/api/v1/weddings", { data: { name } });
  const { id } = (await made.json()) as { id: number };
  await page.goto("/weddings");
  await expect(page.getByRole("region", { name: ro("Storage for receipts") })).toContainText(ro("Left to give"));
  const card = page.getByRole("listitem", { name });
  await expect(card).toContainText("128 MB");
  await pickAction(card, name, ro("Change the storage limit"));
  await page.getByRole("dialog").getByLabel(ro("Limit, in MB")).fill("64");
  await page.getByRole("dialog").getByRole("button", { name: ro("Save"), exact: true }).click();
  await expect(card).toContainText("64 MB");
  await expectNoHorizontalScroll(page);
  await page.goto("/settings");
  await expect(page.getByRole("region", { name: ro("Storage for receipts") })).toContainText("64 MB");

  // Who the privacy notice names; the other browser's test may save its own at the same time.
  const contact = page.getByRole("region", { name: ro("Contact in the privacy notice") });
  await contact.getByLabel(ro("Who is responsible for the app")).fill("Ana Exemplu");
  await contact.getByLabel(ro("Contact email")).fill(`contact-${testInfo.project.name.toLowerCase().replace(/\W/g, "")}@example.com`);
  await contact.getByRole("button", { name: ro("Save contact") }).click();
  await expect(page.getByRole("status")).toContainText(ro("Contact saved."));
  await expectNoHorizontalScroll(page);
  const notice = await context.newPage();
  await notice.goto("/privacy");
  await expect(notice.getByRole("article")).toContainText(/Ana Exemplu[^]*contact-\w+@example\.com/);
  await notice.close();

  await page.request.delete(`/api/v1/weddings/${id}`, { data: { name } });
  await context.close();
});

test("master account: changes how many weddings an account can own", async ({ browser }, testInfo) => {
  const username = `e2e-limita-${testInfo.project.name}-${testInfo.retry}`;
  const theirs = await otherBrowser(browser, testInfo);
  const made = await theirs.request.post("/api/auth/sign-up", { data: { username, email: `${username}@example.com`, password: OWN_PASSWORD } });
  expect(made.ok(), await made.text()).toBeTruthy();
  const { id } = (await made.json()) as { id: number };

  const { context, page } = await signInAsMaster(browser, testInfo);
  await page.goto("/accounts");
  const row = page.getByRole("listitem", { name: username });
  await expect(row).toContainText("0 din 3");
  await pickAction(row, username, ro("Change the limit of weddings"));
  await page.getByRole("dialog").getByLabel(ro("Weddings of their own, at most")).fill("1");
  await page.getByRole("dialog").getByRole("button", { name: ro("Save"), exact: true }).click();
  await expect(row).toContainText("0 din 1");

  // At their limit, "New wedding" says so instead of asking for a name.
  const other = await theirs.newPage();
  const own = uniqueName(testInfo, "Limita");
  const owned = (await (await other.request.post("/api/v1/weddings", { data: { name: own } })).json()) as { id: number };
  await other.goto("/weddings");
  await expect(other.getByRole("listitem", { name: own })).toBeVisible();
  await expect(async () => {
    await other.getByRole("button", { name: ro("New wedding") }).click({ timeout: 1000 });
    await expect(other.getByRole("dialog")).toContainText("limita de nunți (1)", { timeout: 1000 });
  }).toPass();
  await expectNoHorizontalScroll(other);
  await other.request.delete(`/api/v1/weddings/${owned.id}`, { data: { name: own } });
  await page.request.delete(`/api/v1/accounts/${id}`);
  await theirs.close();
  await context.close();
});
