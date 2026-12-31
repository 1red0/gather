import { expect, test } from "@playwright/test";

import { translator } from "../src/shared/i18n";
import { STORAGE_STATE } from "../playwright.config";
import { expectNoHorizontalScroll, popupsClosed, ro, unfold, openMore } from "./helpers";

test.use({ storageState: { cookies: [], origins: [] } });

test("a visitor answers an invitation on the home page, in Romanian and in English", async ({ page }) => {
  for (const lang of ["ro", "en"] as const) {
    const t = translator(lang);
    await page.goto(lang === "ro" ? "/" : "/en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      t("Plan your wedding in one place, from the guest list to the last table"),
    );
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expectNoHorizontalScroll(page);
    const preview = page.getByRole("dialog", { name: t("Heart wreath") });
    await expect(async () => {
      await page.getByRole("button", { name: t("Heart wreath") }).click({ timeout: 2000 });
      await expect(preview).toBeVisible({ timeout: 2000 });
    }).toPass();
    await preview.getByRole("button", { name: t("See the form") }).click();
    await preview.getByText(t("Yes, I'll be there")).click();
    await preview.getByText(t("No, I'm coming alone")).click();
    await preview
      .getByRole("group", { name: t("Are you bringing children?") })
      .getByText(t("No"), { exact: true })
      .click();
    await preview.getByRole("button", { name: t("Send my answer") }).click();
    await expect(preview.getByRole("button", { name: t("Send my answer") })).toBeHidden();
    await expect(preview.getByRole("link", { name: t("Make an account") })).toHaveAttribute("href", "/sign-up");
  }
});

test("what a visitor picks changes the page, its pictures and the demo", async ({ page }) => {
  const t = translator("en");
  const html = page.locator("html");
  await page.goto("/en");
  const pick = (group: string, name: string) =>
    expect(async () => {
      const choice = page.getByRole("radiogroup", { name: t(group) }).getByRole("radio", { name: t(name) });
      await choice.click({ timeout: 2000 });
      await expect(choice).toBeChecked({ timeout: 1000 });
    }).toPass();
  await pick("Light or dark", "Dark");
  await pick("Wedding colours", "Blue");

  const picture = page.locator(".home-screen.is-dark img").first();
  await picture.scrollIntoViewIfNeeded();
  // The picture for these colours is there and loads.
  await expect
    .poll(() =>
      picture.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0 && image.currentSrc),
    )
    .toMatch(/guests-en-blue-dark-(wide|phone)\.webp$/);
  await expect(page.locator(".home-live")).toHaveCount(0);

  // Each look brings its own decorations.
  await expect(page.locator(".home-invitation .decor-vine .card-top")).toBeVisible();
  await pick("The app's look", "Save the Date");
  await expect(page.locator(".home-invitation .decor-flowers .card-corner").first()).toBeVisible();
  await expect(page.locator(".home-invitation .decor-vine")).toHaveCount(0);
  await pick("The app's lettering", "Calligraphic titles");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("font-family", /Gather Script/);
  await pick("The app's material", "Watercolour");
  await expectNoHorizontalScroll(page);
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(html).toHaveAttribute("data-palette", "blue");

  // No picture has this look: the demo's own screen stands in, in the page's language, and follows the next choices too.
  await page.locator(".home-window").first().scrollIntoViewIfNeeded();
  await expect(page.locator(".home-live").first()).toHaveAttribute("data-ready", "");
  const screen = page.locator(".home-live").first().contentFrame();
  await expect(screen.locator("h1")).toHaveText(t("Guests"));
  const shows = async (choices: Record<string, string>) => {
    for (const [name, value] of Object.entries(choices))
      await expect(screen.locator("html")).toHaveAttribute(`data-${name}`, value);
  };
  await shows({ theme: "dark", palette: "blue", look: "save-the-date", lettering: "script", material: "watercolour" });
  await pick("Wedding colours", "Red");
  await pick("The app's look", "Heart leaves");
  await pick("The app's material", "Smooth");
  await shows({ theme: "dark", palette: "red", look: "leaves", lettering: "script", material: "smooth" });
  await expect(screen.locator(".decor-leaves").first()).toBeAttached();
  await pick("Wedding colours", "Blue");
  await pick("The app's look", "Save the Date");
  await pick("The app's material", "Watercolour");

  await page
    .getByRole("link", { name: t("Try the demo") })
    .first()
    .click();
  await expect(page.getByRole("heading", { level: 1, name: t("Dashboard") })).toBeVisible();
  // The demo's answers are in by now, and none of them puts the usual look back.
  await expect(page.getByText("Ana & Mihai (demo)").first()).toBeAttached();
  await expect(html).toHaveAttribute("data-palette", "blue");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(html).toHaveAttribute("data-look", "save-the-date");
  await expect(html).toHaveAttribute("data-lettering", "script");
  await expect(html).toHaveAttribute("data-material", "watercolour");
});

test("the page's language follows the visitor into the demo", async ({ page }) => {
  const t = translator("en");
  await page.goto("/");
  await page.getByRole("link", { name: "EN", exact: true }).click();
  await expect(page).toHaveURL(/\/en$/);
  await page
    .getByRole("link", { name: t("Try the demo") })
    .first()
    .click();
  await expect(page).toHaveURL(/\/demo\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1, name: t("Dashboard") })).toBeVisible();
});

test("a visitor changes the demo's guest list, finds it whole again after a reload, and nothing reaches the server", async ({
  page,
}) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    if (/\/api\/(v1|auth)\//.test(request.url())) calls.push(request.url());
  });
  await page.goto("/demo/guests");
  await openMore(page);
  await expect(page.getByRole("button", { name: ro("Export PDF") })).toBeVisible();
  // The demo has no server that would make the file.
  await expect(page.getByRole("button", { name: ro("Download CSV") })).toHaveCount(0);
  await expect(
    page.getByText(
      ro(
        "This is a demo with an invented wedding. Change anything: nothing is saved, and it starts over when you reload the page.",
      ),
    ),
  ).toBeVisible();
  const guest = page.getByRole("row", { name: /Cosmin Albu/ });
  // What is typed before the page is ready is lost, so type again until the list answers.
  const find = () =>
    expect(async () => {
      await page.getByRole("searchbox").first().fill("");
      await page.getByRole("searchbox").first().fill("Cosmin Albu");
      await expect(guest).toHaveCount(1, { timeout: 1000 });
      await expect(page.getByRole("row", { name: /Ana Ionescu/ })).toHaveCount(0, { timeout: 1000 });
    }).toPass();
  await find();
  await unfold(guest);
  await guest.getByRole("button", { name: ro("Delete") }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: ro("Delete permanently") })
    .click();
  await expect(guest).toHaveCount(0);
  await popupsClosed(page);
  await page.reload();
  await find();
  expect(calls).toEqual([]);
});

test("every page of the demo opens and fits the screen", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const path of [
    "dashboard",
    "event",
    "tasks",
    "expenses",
    "guests",
    "seating",
    "venues",
    "attires",
    "decorations",
    "entertainments",
    "photo-videos",
    "other-expenses",
    "history",
    "settings",
  ]) {
    await page.goto(`/demo/${path}`);
    await expect(page.getByRole("heading", { level: 1 }), path).toBeVisible();
    await expectNoHorizontalScroll(page);
  }
  expect(errors).toEqual([]);
});

test("the home page takes someone signed in to their wedding", async ({ browser }) => {
  const context = await browser.newContext({ storageState: STORAGE_STATE });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page).toHaveURL(/\/dashboard$/);
  await context.close();
});
