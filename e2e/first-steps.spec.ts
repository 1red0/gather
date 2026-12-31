import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, joinWedding, ro } from "./helpers";

/** With an account of their own: the other tests share a wedding that is well under way. */
test("a new wedding: the first steps, the first guest and the usual tasks", async ({ page, browser }, testInfo) => {
  const username = `e2e-pasi-${testInfo.project.name}-${testInfo.retry}`;
  const { context } = await joinWedding(browser, testInfo, page.request, username);
  const made = await context.request.post("/api/v1/weddings", {
    data: { name: "Nunta nouă", date: "2099-06-12" },
  });
  expect(made.ok(), await made.text()).toBeTruthy();
  const own = await context.newPage();
  await own.goto("/dashboard");

  const steps = own.getByRole("region", { name: ro("First steps") });
  await expect(steps.getByRole("listitem").filter({ hasText: ro("The wedding date") })).toContainText(ro("Done"));
  await expect(own.getByText(ro("RSVP summary"))).toHaveCount(0);
  await expectNoHorizontalScroll(own);

  await own.getByRole("button", { name: ro("Add guest") }).click();
  await own.getByRole("dialog").getByLabel(ro("Full name")).first().fill("Ioana Marin");
  await own.getByRole("dialog").locator('select[name="guest_type"]').selectOption("friend");
  await own.getByRole("dialog").locator('select[name="guest_side"]').selectOption("bride");
  await own
    .getByRole("dialog")
    .getByRole("button", { name: ro("Save"), exact: true })
    .click();
  await expect(own.getByRole("link", { name: ro("Tables & seating") }).last()).toBeVisible();

  await steps.getByRole("link", { name: ro("The to-dos") }).click();
  await own.getByRole("button", { name: ro("Add the usual list") }).click();
  const dialog = own.getByRole("dialog");
  await dialog.getByLabel(ro("Book the band or the DJ")).uncheck();
  await expectNoHorizontalScroll(own);
  await dialog.locator('button[type="submit"]').click();
  await expect(own.getByRole("cell", { name: ro("Order the rings"), exact: true })).toBeVisible();
  await expect(own.getByRole("cell", { name: ro("Book the band or the DJ") })).toHaveCount(0);
  await expect(own.getByRole("button", { name: ro("Add the usual list") })).toHaveCount(0);

  await own.goto("/dashboard");
  await own.getByRole("button", { name: ro("Hide"), exact: true }).click();
  await expect(steps).toHaveCount(0);
  await context.close();
});
