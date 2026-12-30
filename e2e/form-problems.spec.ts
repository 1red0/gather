/** What a form says about the fields that are wrong. */
import { expect, type Locator, test } from "@playwright/test";

import { REFUSALS } from "../src/shared/domain/refusals";
import { openDialog, ro, uniqueName } from "./helpers";

const summary = ro("Check the fields marked in red.");

async function expectProblem(field: Locator, problem: string) {
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toHaveAccessibleDescription(problem);
}

test("each wrong field of an expense says why, until it is right", async ({ page }) => {
  await page.goto("/attires");
  const dialog = page.getByRole("dialog", { name: ro("Add attire item") });
  await openDialog(page.getByRole("button", { name: ro("Add attire item") }), dialog);
  const price = dialog.locator('input[name="price"]');
  await price.fill("33,33");
  await dialog.getByRole("button", { name: ro("Add payment") }).click();
  await dialog.getByLabel(ro("Payment {n}: amount", { n: 1 })).fill("10");
  const day = dialog.locator('input[type="date"][max]').first();
  await day.fill("2099-06-01");
  await price.fill("33,3333");
  await dialog.getByRole("button", { name: ro("Save details"), exact: true }).click();

  await expect(dialog.getByRole("alert")).toHaveText(summary);
  await expectProblem(price, ro("Write the amount as 5000 or 5.000,50."));
  await expectProblem(day, ro("The day can't be in the future."));
  for (const field of await dialog.locator("select[aria-invalid]").all()) await field.selectOption({ index: 1 });
  await price.fill("33,33");
  await expect(price).not.toHaveAttribute("aria-invalid");
  await day.fill("2026-01-10");
  await expect(dialog.locator(".field-problem")).toHaveCount(0);
  await expect(dialog.getByRole("alert")).toHaveCount(0);
});

test("a wrong phone number is marked, with one sentence", async ({ page }) => {
  await page.goto("/guests");
  const dialog = page.getByRole("dialog", { name: ro("Add guest") });
  await openDialog(page.getByRole("button", { name: ro("Add guest") }), dialog);
  const phone = dialog.locator('input[name="phone"]');
  await phone.fill("abc");
  await dialog.getByRole("button", { name: ro("Save details"), exact: true }).click();
  await expectProblem(phone, ro(REFUSALS.phoneDigits));
});

test("a venue's links are saved without typing https://", async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, "Conac");
  await page.goto("/venues");
  const dialog = page.getByRole("dialog", { name: ro("Add venue") });
  await openDialog(page.getByRole("button", { name: ro("Add venue") }), dialog);
  await dialog.locator('input[name="name"]').fill(name);
  await dialog.locator('select[name="venue_type"]').selectOption("city_hall");
  await dialog.locator('input[name="contact_website"]').fill("www.conac.example.ro");
  await dialog.locator('input[name="map_url"]').fill("Conac Model https://maps.app.goo.gl/abc123");
  await dialog.getByRole("button", { name: ro("Save details"), exact: true }).click();
  await expect(dialog).toBeHidden();
  const venues = (await (await request.get("/api/v1/venues?limit=1000")).json()) as Array<Record<string, unknown>>;
  const saved = venues.find((venue) => venue.name === name);
  expect(saved).toMatchObject({
    contact_website: "https://www.conac.example.ro",
    map_url: "https://maps.app.goo.gl/abc123",
  });
  await request.delete(`/api/v1/venues/${String(saved?.id)}`);
});

test.describe("signing up", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("says everything that is wrong at once, and can show the password", async ({ page }) => {
    await page.goto("/sign-up");
    const field = (name: string) => page.locator(`input[name="${name}"]`);
    await field("username").fill("Andreea Radu");
    await field("email").fill("andreea@example");
    await field("password").fill("nunta2027");
    await field("repeat_password").fill("nunta2028");
    await page.getByRole("button", { name: ro("Create account"), exact: true }).click();
    await expectProblem(field("username"), ro(REFUSALS.usernameNotValid));
    await expectProblem(field("email"), ro(REFUSALS.emailNotValid));
    await expectProblem(field("password"), ro("At least 10 characters."));
    await expectProblem(field("repeat_password"), ro("The two passwords are not the same."));

    await page.getByRole("button", { name: new RegExp(`^${ro("Show")}.*${ro("Password")}$`) }).click();
    await expect(field("password")).toHaveAttribute("type", "text");
    await expect(field("password")).toHaveValue("nunta2027");
  });
});
