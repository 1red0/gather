/**
 * What the page looks like: light or dark, and the wedding's colours, look, lettering
 * and material.
 *
 * Light, dark, or whatever the device is set to (the default). The choice is
 * kept in a cookie, as the language is, so it belongs to this browser.
 *
 * Pages are prerendered, so the theme is only known in the browser: a script
 * in <head> puts data-theme on <html> before the first paint, and again when
 * the device's setting or the choice changes. styles/dark.css does the rest.
 *
 * The colours (data-palette) and the look, i.e. the plants the app is
 * decorated with (data-look), are the wedding's, saved on the server. So is
 * how much is in calligraphic letters (data-lettering) and what the pages look made of
 * (data-material), with any look. Cookies keep the last ones seen, so the
 * script can show them before the first paint; the look's holds all three:
 * "vine", or "vine.script.watercolour" when the others were picked too.
 */
import {
  DEFAULT_LOOK,
  LETTERINGS,
  LOOKS,
  PALETTES,
  type Lettering,
  type Look,
  type Material,
  type Palette,
} from "@/shared/domain/enums";
import { THEME_COLORS } from "./palette";

export type ThemeChoice = "system" | "light" | "dark";

export const THEME_CHOICES: readonly ThemeChoice[] = ["system", "light", "dark"];
const THEME_COOKIE = "gather.theme";
const PALETTE_COOKIE = "gather.palette";
const LOOK_COOKIE = "gather.look";
const THEME_EVENT = "gather:theme";

function savedCookie(cookies: string, name: string): string | undefined {
  return cookies
    .split("; ")
    .find((cookie) => cookie.startsWith(`${name}=`))
    ?.slice(name.length + 1);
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
  const value = savedCookie(document.cookie, LOOK_COOKIE)?.split(".")[0];
  return LOOKS.find((look) => look === value) ?? DEFAULT_LOOK;
}

/** Shows the wedding's look at once and remembers it for the next page load. */
export function showLook(look: Look): void {
  if (look !== shownLook()) saveLook(look, shownLettering(), shownMaterial());
}

/** Whether the look's cookie has this choice after the look. */
const pickedWithLook = (choice: Lettering | Material) =>
  typeof document !== "undefined" && !!savedCookie(document.cookie, LOOK_COOKIE)?.split(".").includes(choice);

/** How much this browser writes in calligraphic letters; nothing until another is known. */
export function shownLettering(): Lettering {
  return LETTERINGS.find(pickedWithLook) ?? "simple";
}

/** Shows the wedding's lettering at once and remembers it for the next page load. */
export function showLettering(lettering: Lettering): void {
  if (lettering !== shownLettering()) saveLook(shownLook(), lettering, shownMaterial());
}

/** What this browser's pages look made of; smooth until another is known. */
export function shownMaterial(): Material {
  return pickedWithLook("watercolour") ? "watercolour" : "smooth";
}

/** Shows the wedding's material at once and remembers it for the next page load. */
export function showMaterial(material: Material): void {
  if (material !== shownMaterial()) saveLook(shownLook(), shownLettering(), material);
}

/** The defaults are left out, so the cookie of a wedding without them stays as it was. */
const saveLook = (look: Look, lettering: Lettering, material: Material) =>
  saveCookie(
    LOOK_COOKIE,
    [look, ...(lettering === "simple" ? [] : [lettering]), ...(material === "watercolour" ? [material] : [])].join("."),
  );

/** All at once, for the wedding somebody just signed in to or opened. Somebody new has none yet and sees the defaults. */
export function showAppearance(
  palette: Palette = "green",
  look: Look = DEFAULT_LOOK,
  lettering: Lettering = "simple",
  material: Material = "smooth",
): void {
  showPalette(palette);
  showLook(look);
  showLettering(lettering);
  showMaterial(material);
}

/** For useSyncExternalStore: tells React when the choice, the palette, the look, the lettering or the material changes. */
export function onThemeChoice(listener: () => void): () => void {
  window.addEventListener(THEME_EVENT, listener);
  return () => window.removeEventListener(THEME_EVENT, listener);
}

/**
 * Tells a page of this site in a frame that a choice changed here: it reads the same cookies.
 * Twice, because Safari answers a page that has just read its cookies from a copy it keeps
 * for a few milliseconds: the first time the frame may still see the choice before this one.
 */
export function tellFrame(frame: HTMLIFrameElement | null): void {
  const tell = () => frame?.contentWindow?.dispatchEvent(new Event(THEME_EVENT));
  tell();
  setTimeout(tell, 100);
}

/** `ending` is what may follow the value, as a pattern. */
const cookiePattern = (name: string, values: readonly string[], ending = "") =>
  `/(?:^|; )${name.replace(".", "\\.")}=(${values.join("|")})${ending}(?:;|$)/`;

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
    var look = document.cookie.match(${cookiePattern(LOOK_COOKIE, LOOKS, String.raw`(?:\.(${LETTERINGS.slice(1).join("|")}))?(\.watercolour)?`)});
    var theme = (saved ? saved[1] === "dark" : device.matches) ? "dark" : "light";
    var palette = picked ? picked[1] : "green";
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.palette = palette;
    document.documentElement.dataset.look = look ? look[1] : "${DEFAULT_LOOK}";
    document.documentElement.dataset.lettering = look && look[2] || "simple";
    document.documentElement.dataset.material = look && look[3] ? "watercolour" : "smooth";
    bars.content = colors[palette][theme];
  }
  apply();
  document.head.prepend(bars);
  device.addEventListener("change", apply);
  addEventListener("${THEME_EVENT}", apply);
})();`;
