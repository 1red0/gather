/**
 * Takes the pictures of the app that the home page shows (public/home), from
 * the demo and its invented wedding, in each palette. Run it again when one of those screens
 * changes its look: `pnpm home:pictures`, with `pnpm dev` or `pnpm start` running.
 * Another address goes last: `pnpm home:pictures http://localhost:3200`.
 */
import fs from "node:fs";
import path from "node:path";

import { type Browser, chromium, type Page } from "@playwright/test";

import { PALETTES } from "@/shared/domain/enums";

import { runScript } from "./run-script";

const base = process.argv[2] ?? "http://localhost:3000";
const folder = path.resolve(import.meta.dirname, "../public/home");

const PAGES = ["guests", "seating", "expenses", "dashboard"];
const SIZES = [
  { name: "wide", viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5 },
  { name: "phone", viewport: { width: 390, height: 520 }, deviceScaleFactor: 2 },
];

/** Leaves out what is only the demo's, and the bars of a phone. */
const ONLY_THE_SCREEN =
  ".demo-top, .tab-bar, nextjs-portal { display: none !important; } .demo-top + .page-content.page-content { padding-top: 44px; }";

/** Every way a screen is shown: the pictures' names end with it. */
const WAYS = ["ro", "en"]
  .flatMap((lang) => PALETTES.map((palette) => ({ lang, palette })))
  .flatMap((way) => ["light", "dark"].map((theme) => ({ ...way, theme })))
  .flatMap((way) => SIZES.map((size) => ({ ...way, size })));

/** The browser packs a picture as WebP, so no picture library is needed. */
async function toWebp(page: Page, png: Buffer): Promise<Buffer> {
  const webp = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext("2d")?.drawImage(image, 0, 0);
    return canvas.toDataURL("image/webp", 0.82).split(",")[1] ?? "";
  }, png.toString("base64"));
  return Buffer.from(webp, "base64");
}

async function takePicture(page: Page, screen: string): Promise<Buffer> {
  await page.goto(`${base}/demo/${screen}`, { waitUntil: "networkidle" });
  await page.locator("h1").first().waitFor();
  await page.addStyleTag({ content: ONLY_THE_SCREEN });
  await page.waitForTimeout(500);
  return toWebp(page, await page.screenshot());
}

/** Takes every screen in one language, palette, theme and size. */
async function takeAll(browser: Browser, { lang, palette, theme, size: { name, ...size } }: (typeof WAYS)[number]) {
  const context = await browser.newContext({ ...size, reducedMotion: "reduce", timezoneId: "Europe/Bucharest" });
  await context.addCookies([
    { name: "gather.lang", value: lang, url: base },
    { name: "gather.theme", value: theme, url: base },
    { name: "gather.palette", value: palette, url: base },
  ]);
  const page = await context.newPage();
  for (const screen of PAGES) {
    const file = path.join(folder, `${screen}-${lang}-${palette}-${theme}-${name}.webp`);
    fs.writeFileSync(file, await takePicture(page, screen));
  }
  await context.close();
}

async function main() {
  fs.mkdirSync(folder, { recursive: true });
  const browser = await chromium.launch(
    process.env.E2E_CHROMIUM_PATH ? { executablePath: process.env.E2E_CHROMIUM_PATH } : {},
  );
  for (const way of WAYS) await takeAll(browser, way);
  await browser.close();
}

runScript(main);
