/**
 * Takes the pictures of the app that the home page shows (public/home), from
 * the demo and its invented wedding, in each palette. Run it again when one of those screens
 * changes its look: `pnpm home:pictures`, with `pnpm dev` or `pnpm start` running.
 * Another address goes last: `pnpm home:pictures http://localhost:3200`.
 */
import fs from "node:fs";
import path from "node:path";

import { chromium } from "@playwright/test";

import { PALETTES } from "@/shared/domain/enums";

const base = process.argv[2] ?? "http://localhost:3000";
const folder = path.resolve(import.meta.dirname, "../public/home");

const PAGES = ["guests", "seating", "expenses", "dashboard"];
const SIZES = [
  { name: "wide", viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5 },
  { name: "phone", viewport: { width: 390, height: 520 }, deviceScaleFactor: 2 },
];

async function main() {
  fs.mkdirSync(folder, { recursive: true });
  const browser = await chromium.launch(
    process.env.E2E_CHROMIUM_PATH ? { executablePath: process.env.E2E_CHROMIUM_PATH } : {},
  );
  for (const [lang, palette] of ["ro", "en"].flatMap((one) => PALETTES.map((colours) => [one, colours] as const))) {
    for (const theme of ["light", "dark"]) {
      for (const { name, ...size } of SIZES) {
        const context = await browser.newContext({ ...size, reducedMotion: "reduce", timezoneId: "Europe/Bucharest" });
        await context.addCookies([
          { name: "gather.lang", value: lang, url: base },
          { name: "gather.theme", value: theme, url: base },
          { name: "gather.palette", value: palette, url: base },
        ]);
        const page = await context.newPage();
        for (const screen of PAGES) {
          await page.goto(`${base}/demo/${screen}`, { waitUntil: "networkidle" });
          await page.locator("h1").first().waitFor();
          await page.addStyleTag({
            content:
              ".demo-top, .tab-bar, nextjs-portal { display: none !important; } .demo-top + .page-content.page-content { padding-top: 44px; }",
          });
          await page.waitForTimeout(500);
          const png = (await page.screenshot()).toString("base64");
          // The browser packs it as WebP, so no picture library is needed.
          const webp = await page.evaluate(async (data) => {
            const image = new Image();
            image.src = `data:image/png;base64,${data}`;
            await image.decode();
            const canvas = document.createElement("canvas");
            canvas.width = image.width;
            canvas.height = image.height;
            canvas.getContext("2d")!.drawImage(image, 0, 0);
            return canvas.toDataURL("image/webp", 0.82).split(",")[1] ?? "";
          }, png);
          fs.writeFileSync(
            path.join(folder, `${screen}-${lang}-${palette}-${theme}-${name}.webp`),
            Buffer.from(webp, "base64"),
          );
        }
        await context.close();
      }
    }
  }
  await browser.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
