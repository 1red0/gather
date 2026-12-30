import { THEME_SCRIPT } from "@/shared/appearance/theme";
import { PALETTES } from "@/shared/domain/enums";
import { LANGS, translator } from "@/shared/i18n";
import { LANG_COOKIE } from "@/shared/i18n/cookie";
import { paletteColors, THEME_COLORS } from "@/shared/appearance/palette";

/**
 * The app's service worker (/sw.js), and the page it shows without internet.
 *
 * It keeps nothing on the device: no pages, no API answers, no old version of
 * the app. The offline page is written inside the script itself. So nothing
 * about a wedding can stay behind on a phone, and a release is never hidden by
 * something saved before it. Keep it that way: saving planner data would need
 * Andrei's decision and the privacy notice.
 */

const TITLE = "No connection";
const TEXT =
  "Gather needs the internet to show your wedding. What you saved is safe, and this page opens by itself when the connection is back.";
const RETRY = "Try again";

/** In the wedding's colours, on the menu's ground, which has a light and a dark version. */
const colours = PALETTES.map((palette) => {
  const { lime, forest } = paletteColors(palette);
  return `[data-palette="${palette}"] { --ground: ${THEME_COLORS[palette].light}; --lime: ${lime}; --forest: ${forest}; }
[data-palette="${palette}"][data-theme="dark"] { --ground: ${THEME_COLORS[palette].dark}; }`;
}).join("\n");
const { surface, gold } = paletteColors("green");

const inLanguage = LANGS.map((lang) => {
  const t = translator(lang);
  return `<main lang="${lang}"><h1>${t(TITLE)}</h1><p>${t(TEXT)}</p><button type="button">${t(RETRY)}</button></main>`;
}).join("\n");

export const OFFLINE_PAGE = `<!DOCTYPE html>
<html lang="ro">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Gather</title>
<script>${THEME_SCRIPT}</script>
<style>
${colours}
body { box-sizing: border-box; min-height: 100vh; min-height: 100dvh; margin: 0; padding: 24px; display: grid; place-content: center; justify-items: center; gap: 28px; color: ${surface}; background: var(--ground); font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; text-align: center; }
.brand { display: flex; align-items: center; gap: 10px; font: 26px Georgia, "Times New Roman", serif; }
.brand i { width: 34px; height: 34px; display: grid; place-items: center; border-radius: 50%; color: var(--forest); background: var(--lime); font-size: 20px; font-style: normal; }
.brand b { color: ${gold}; font-weight: 400; }
main { max-width: 380px; }
html[lang="ro"] main[lang="en"], html[lang="en"] main[lang="ro"] { display: none; }
h1 { margin: 0; font: 34px/1.2 Georgia, "Times New Roman", serif; }
p { margin: 12px 0 24px; }
button { min-height: 44px; padding: 0 22px; border: 0; border-radius: 9px; color: var(--forest); background: var(--lime); font: inherit; font-weight: 650; cursor: pointer; }
button:focus-visible { outline: 2px solid ${surface}; outline-offset: 3px; }
</style>
</head>
<body>
<div class="brand" aria-hidden="true"><i>G</i><span>gather<b>.</b></span></div>
${inLanguage}
<script>
if (document.cookie.split("; ").includes("${LANG_COOKIE}=en")) document.documentElement.lang = "en";
const again = () => location.reload();
for (const button of document.querySelectorAll("button")) button.addEventListener("click", again);
// The browser says only once that it is online, often before anything answers. So the page asks the server itself, less
// and less often, and opens again when it answers.
let pause = 2000;
let next = setTimeout(look, pause);
async function look() {
  try {
    if ((await fetch("/sw.js", { method: "HEAD", cache: "no-store" })).ok) return again();
  } catch {}
  clearTimeout(next);
  next = setTimeout(look, pause);
  pause = Math.min(pause * 2, 30000);
}
function lookNow() {
  pause = 1000;
  look();
}
addEventListener("online", lookNow);
document.addEventListener("visibilitychange", () => document.hidden || lookNow());
</script>
</body>
</html>`;

/** Nothing on the page comes from anywhere else; it only asks Gather's own server if it answers. */
const OFFLINE_CSP =
  "default-src 'none'; connect-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'";

export const SERVICE_WORKER = `// Shows a page of its own when there is no internet. Saves nothing: see src/features/planner/server/service-worker.ts.
const OFFLINE_PAGE = ${JSON.stringify(OFFLINE_PAGE)};

// A new release's worker takes over at once.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  // With preloading on, the browser asks twice for what this worker leaves to it, and Google's sign-in code works only
  // once. Workers before this one turned it on, and a browser keeps that until it is turned off.
  if (self.registration.navigationPreload) event.waitUntil(self.registration.navigationPreload.disable());
});

async function page(request) {
  try {
    return await fetch(request);
  } catch {
    return new Response(OFFLINE_PAGE, {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": ${JSON.stringify(OFFLINE_CSP)} },
    });
  }
}

self.addEventListener("fetch", (event) => {
  // Only whole pages. Never files and data from the API, nor guests' and invite links.
  if (event.request.mode !== "navigate" || event.request.method !== "GET") return;
  if (/^\\/(?:api|rsvp|invite)\\//.test(new URL(event.request.url).pathname)) return;
  event.respondWith(page(event.request));
});
`;
