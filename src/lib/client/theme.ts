/**
 * What the page looks like: light or dark, and the wedding's colours and look.
 *
 * Light, dark, or whatever the device is set to (the default). The choice is
 * kept in a cookie, as the language is, so it belongs to this browser.
 *
 * Pages are prerendered, so the theme is only known in the browser: a script
 * in <head> puts data-theme on <html> before the first paint, and again when
 * the device's setting or the choice changes. globals.css does the rest.
 *
 * The colours (data-palette) and the look, i.e. the plants the app is
 * decorated with (data-look), are the wedding's, saved on the server. Cookies
 * keep the last ones seen, so the script can show them before the first paint.
 */
import { DEFAULT_LOOK, LOOKS, PALETTES, type Look, type Palette } from "@/lib/domain/enums";
import { THEME_COLORS } from "@/lib/palette";

export type ThemeChoice = "system" | "light" | "dark";

export const THEME_CHOICES: readonly ThemeChoice[] = ["system", "light", "dark"];
const THEME_COOKIE = "gather.theme";
const PALETTE_COOKIE = "gather.palette";
const LOOK_COOKIE = "gather.look";
const THEME_EVENT = "gather:theme";

function savedCookie(cookies: string, name: string): string | undefined {
  return cookies.split("; ").find((cookie) => cookie.startsWith(`${name}=`))?.slice(name.length + 1);
}

/** Keeps a choice for a year and tells the page's script and the switches. */
function saveCookie(name: string, value: string): void {
  document.cookie = `${name}=${value}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  window.dispatchEvent(new Event(THEME_EVENT));
}

/** The saved choice in a cookie header; anything unknown counts as "system". */
export function themeChoice(cookies: string): ThemeChoice {
  const value = savedCookie(cookies, THEME_COOKIE);
  return THEME_CHOICES.find((choice) => choice === value) ?? "system";
}

export const saveThemeChoice = (choice: ThemeChoice): void => saveCookie(THEME_COOKIE, choice);

/** The palette this browser shows; green on the server and until another is known. */
export function shownPalette(): Palette {
  if (typeof document === "undefined") return "green";
  const value = savedCookie(document.cookie, PALETTE_COOKIE);
  return PALETTES.find((palette) => palette === value) ?? "green";
}

/** Shows the wedding's colours at once and remembers them for the next page load. */
export function showPalette(palette: Palette): void {
  if (palette !== shownPalette()) saveCookie(PALETTE_COOKIE, palette);
}

/** The look this browser shows; the default until another is known. */
export function shownLook(): Look {
  if (typeof document === "undefined") return DEFAULT_LOOK;
  const value = savedCookie(document.cookie, LOOK_COOKIE);
  return LOOKS.find((look) => look === value) ?? DEFAULT_LOOK;
}

/** Shows the wedding's look at once and remembers it for the next page load. */
export function showLook(look: Look): void {
  if (look !== shownLook()) saveCookie(LOOK_COOKIE, look);
}

/** Both at once: the wedding somebody just signed in to or opened, or none yet. */
export function showAppearance({ palette, look }: { palette: Palette; look: Look } = { palette: "green", look: DEFAULT_LOOK }): void {
  showPalette(palette);
  showLook(look);
}

/** For useSyncExternalStore: tells React when the choice, the palette or the look changes. */
export function onThemeChoice(listener: () => void): () => void {
  window.addEventListener(THEME_EVENT, listener);
  return () => window.removeEventListener(THEME_EVENT, listener);
}

const cookiePattern = (name: string, values: readonly string[]) => `/(?:^|; )${name.replace(".", "\\.")}=(${values.join("|")})(?:;|$)/`;

/**
 * The script for <head>. Its theme-color goes first in <head>, before the two
 * that follow the device (layout.tsx), because browsers use the first match.
 */
export const THEME_SCRIPT = `(function () {
  var device = matchMedia("(prefers-color-scheme: dark)");
  var colors = ${JSON.stringify(THEME_COLORS)};
  var bars = document.createElement("meta");
  bars.name = "theme-color";
  function apply() {
    var saved = document.cookie.match(${cookiePattern(THEME_COOKIE, ["light", "dark"])});
    var picked = document.cookie.match(${cookiePattern(PALETTE_COOKIE, PALETTES)});
    var look = document.cookie.match(${cookiePattern(LOOK_COOKIE, LOOKS)});
    var theme = (saved ? saved[1] === "dark" : device.matches) ? "dark" : "light";
    var palette = picked ? picked[1] : "green";
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.palette = palette;
    document.documentElement.dataset.look = look ? look[1] : "${DEFAULT_LOOK}";
    bars.content = colors[palette][theme];
  }
  apply();
  document.head.prepend(bars);
  device.addEventListener("change", apply);
  addEventListener("${THEME_EVENT}", apply);
})();`;
