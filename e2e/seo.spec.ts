import { expect, test } from "@playwright/test";

import { STORAGE_STATE } from "../playwright.config";
import { addGuest, rsvpLink, uniqueName } from "./helpers";
import { itemAt } from "../src/shared/item-at";

// What the server really sends to a robot: signed out, before any script runs.
test.use({ storageState: { cookies: [], origins: [] }, javaScriptEnabled: false });

test("search engines get the public pages, with their address and one heading", async ({ page, request }) => {
  expect(await (await request.get("/robots.txt")).text()).toMatch(/^Sitemap: \S+\/sitemap\.xml$/m);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const addresses = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => new URL(itemAt(match, 1)).pathname);
  expect(addresses).toEqual(expect.arrayContaining(["/", "/en", "/login"]));

  for (const address of addresses) {
    await page.goto(`${address}?next=%2Fguests`);
    await expect(page.locator("head meta[name=robots]")).toHaveAttribute("content", "index, follow");
    await expect(page.locator("head link[rel=canonical]")).toHaveAttribute(
      "href",
      address === "/" ? /^https?:\/\/[^/]+\/?$/ : new RegExp(`${address}$`),
    );
    await expect(page.locator("head meta[name=description]")).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  }
});

test("an RSVP link shows an invitation in a chat, and no names, and stays out of search engines", async ({
  browser,
  playwright,
  baseURL,
}, testInfo) => {
  const couple = await browser.newContext({ storageState: STORAGE_STATE });
  const name = uniqueName(testInfo, "Ilinca");
  const link = await rsvpLink(couple.request, (await addGuest(couple.request, name)).id);
  await couple.close();

  // As WhatsApp asks for it.
  const chat = await playwright.request.newContext({
    ...(baseURL !== undefined && { baseURL }),
    userAgent: "WhatsApp/2.23.20.0",
    storageState: { cookies: [], origins: [] },
  });
  const answer = await chat.get(link);
  expect(answer.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  const html = await answer.text();
  const head = html.slice(0, html.indexOf("</head>"));
  expect(head).toContain('<meta name="robots" content="noindex, nofollow"/>');
  expect(head).toContain('<meta property="og:title" content="Invitație la nuntă"/>');
  expect(html).not.toContain(name);

  const picture = await chat.get(new URL(itemAt(/property="og:image" content="([^"]+)"/.exec(head)!, 1)).pathname);
  expect(picture.headers()["content-type"]).toBe("image/jpeg");
  await chat.dispose();
});
