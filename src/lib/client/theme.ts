/**
 * Light, dark, or whatever the device is set to (the default). The choice is
 * kept in a cookie, as the language is, so it belongs to this browser.
 *
 * Pages are prerendered, so the theme is only known in the browser: a script
 * in <head> puts data-theme on <html> before the first paint, and again when
 * the device's setting or the choice changes. globals.css does the rest.
 */
import { DARK_THEME_COLOR, PALETTE } from "@/lib/palette";

export type ThemeChoice = "system" | "light" | "dark";

export const THEME_CHOICES: readonly ThemeChoice[] = ["system", "light", "dark"];
const THEME_COOKIE = "gather.theme";
const THEME_EVENT = "gather:theme";

/** The saved choice in a cookie header; anything unknown counts as "system". */
export function themeChoice(cookies: string): ThemeChoice {
  const value = cookies.split("; ").find((cookie) => cookie.startsWith(`${THEME_COOKIE}=`))?.slice(THEME_COOKIE.length + 1);
  return THEME_CHOICES.find((choice) => choice === value) ?? "system";
}

export function saveThemeChoice(choice: ThemeChoice): void {
  document.cookie = `${THEME_COOKIE}=${choice}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  window.dispatchEvent(new Event(THEME_EVENT));
}

/** For useSyncExternalStore: tells React when the choice changes. */
export function onThemeChoice(listener: () => void): () => void {
  window.addEventListener(THEME_EVENT, listener);
  return () => window.removeEventListener(THEME_EVENT, listener);
}

/**
 * The script for <head>. Its theme-color goes first in <head>, before the two
 * that follow the device (layout.tsx), because browsers use the first match.
 */
export const THEME_SCRIPT = `(function () {
  var device = matchMedia("(prefers-color-scheme: dark)");
  var bars = document.createElement("meta");
  bars.name = "theme-color";
  function apply() {
    var saved = document.cookie.match(/(?:^|; )${THEME_COOKIE.replace(".", "\\.")}=(light|dark)(?:;|$)/);
    var dark = saved ? saved[1] === "dark" : device.matches;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    bars.content = dark ? "${DARK_THEME_COLOR}" : "${PALETTE.sidebar}";
  }
  apply();
  document.head.prepend(bars);
  device.addEventListener("change", apply);
  addEventListener("${THEME_EVENT}", apply);
})();`;
