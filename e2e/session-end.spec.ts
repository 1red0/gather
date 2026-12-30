/** The session ends under an open page: nothing typed is lost. */
import { expect, test } from "@playwright/test";

import { joinWedding, openDialog, OWN_PASSWORD, ro, uniqueName } from "./helpers";

test("a form goes on after signing in again on the page", async ({ browser, request }, testInfo) => {
  const username = uniqueName(testInfo, "sesiune").replaceAll(" ", "-").toLowerCase();
  const { id, context } = await joinWedding(browser, testInfo, request, username);
  expect((await request.patch(`/api/v1/members/${id}`, { data: { role: "editor" } })).ok()).toBeTruthy();
  const page = await context.newPage();
  await page.goto("/tasks");
  const form = page.getByRole("dialog", { name: ro("Add task") });
  await openDialog(page.getByRole("button", { name: ro("Add task") }), form);
  const title = uniqueName(testInfo, "Sună fotograful");
  await form.getByLabel(ro("Task")).first().fill(title);
  await context.clearCookies();
  await form.getByRole("button", { name: ro("Save details") }).click();

  const again = page.getByRole("dialog", { name: ro("You have been signed out") });
  await again.getByLabel(ro("Password for {name}", { name: username })).fill("not this one");
  await again.getByRole("button", { name: ro("Sign in") }).click();
  await expect(again.getByRole("alert")).toHaveText(ro("Incorrect username or password"));
  await again.getByLabel(ro("Password for {name}", { name: username })).fill(OWN_PASSWORD);
  await again.getByRole("button", { name: ro("Sign in") }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText(title).first()).toBeVisible();
  await context.close();
});
