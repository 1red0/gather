/** A list that can't be loaded. */
import { expect, test } from "@playwright/test";
import { ro } from "./helpers";

test("a list that can't be loaded says why, and loads on another try", async ({ page }) => {
  await page.route("**/api/v1/tasks?*", (route) => route.abort());
  await page.goto("/tasks");
  const problem = page.getByRole("alert").filter({ hasText: ro("Could not load this list.") });
  await expect(problem).toBeVisible();
  await page.unroute("**/api/v1/tasks?*");
  await problem.getByRole("button", { name: ro("Try again") }).click();
  await expect(problem).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
