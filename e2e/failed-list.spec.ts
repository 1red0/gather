/** A list that can't be loaded. */
import { expect, test } from "@playwright/test";
import { ro } from "./helpers";

test("a list without internet says so, and loads by itself when it is back", async ({ page }) => {
  await page.route("**/api/v1/tasks?*", (route) => route.abort());
  await page.goto("/tasks");
  const problem = page.getByRole("alert").filter({ hasText: ro("Could not load this list.") });
  await expect(problem).toContainText(ro("The internet connection is missing or too weak."));
  await expect(problem.getByRole("button", { name: ro("Try again") })).toBeVisible();
  await page.unroute("**/api/v1/tasks?*");
  await expect(problem).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
