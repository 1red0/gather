import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, ro } from "./helpers";
import { itemAt } from "../src/shared/item-at";

test("without internet the planner says so, and comes back by itself", async ({ page, context, browserName }) => {
  // Playwright's WebKit doesn't take a service worker offline with its page.
  test.skip(browserName === "webkit", "needs a browser whose service worker goes offline too");
  await page.goto("/guests");
  await page.evaluate(async () => {
    const { active, installing, waiting } = await navigator.serviceWorker.ready;
    const worker = active ?? waiting ?? installing!;
    if (worker.state !== "activated")
      await new Promise<void>((resolve) =>
        worker.addEventListener("statechange", () => worker.state === "activated" && resolve()),
      );
  });
  await context.setOffline(true);
  await page.goto("/seating");
  await expect(page.getByRole("heading", { name: ro("No connection") })).toBeVisible();
  await expect(page.getByRole("button", { name: ro("Try again") })).toBeVisible();
  await expectNoHorizontalScroll(page);

  await context.setOffline(false);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ro("Tables & seating"));
  expect(await page.evaluate(() => caches.keys())).toEqual([]);
});

test("Settings says how to install the app, the way this browser does it", async ({ page }, testInfo) => {
  await page.goto("/settings");
  const row = page.getByRole("region", { name: ro("Gather as an app") });
  await expect(row).toContainText(
    testInfo.project.name === "iphone-safari" ? "Adăugați la ecranul principal" : /Instalează/,
  );
  await expectNoHorizontalScroll(page);
});

test("in the iPhone's Home Screen app a list goes to the share sheet, and the app stays open", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "iphone-safari", "only iPhones open files over the whole app");
  // As iOS has it on the Home Screen, with a share sheet that first wants a tap of its own.
  await page.addInitScript(() => {
    const shared: string[] = [];
    let asked = 0;
    Object.assign(window, { shared });
    Object.defineProperty(navigator, "standalone", { value: true });
    Object.defineProperty(navigator, "share", {
      value: async ({ files }: { files: File[] }) => {
        asked += 1;
        if (asked === 1) throw new DOMException("Needs a tap", "NotAllowedError");
        shared.push(itemAt(files, 0).name);
      },
    });
  });
  await page.goto("/seating");
  const open = page.getByRole("button", { name: ro("Open or share") });
  await expect(async () => {
    if (!(await open.isVisible())) await page.getByRole("link", { name: ro("Download CSV") }).click({ timeout: 1000 });
    await expect(open).toBeVisible({ timeout: 3000 });
  }).toPass();
  await open.click();
  await expect(open).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { shared: string[] }).shared)).toEqual(["seating-plan.csv"]);
  await expect(page).toHaveURL(/\/seating$/);
});
