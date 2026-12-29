import { afterEach, describe, expect, it, vi } from "vitest";

import {
  onThemeChoice,
  saveThemeChoice,
  showAppearance,
  showLettering,
  showLook,
  showMaterial,
  showPalette,
  shownLettering,
  shownLook,
  shownMaterial,
  shownPalette,
  tellFrame,
  THEME_SCRIPT,
  themeChoice,
} from "@/shared/appearance/theme";
import { THEME_COLORS } from "@/shared/appearance/palette";
import { runInThisContext } from "node:vm";

describe("the saved theme choice", () => {
  it("is the device's setting until someone picks one", () => {
    expect(themeChoice("")).toBe("system");
    expect(themeChoice("gather.lang=en")).toBe("system");
    expect(themeChoice("gather.theme=purple")).toBe("system");
  });

  it("is read among other cookies", () => {
    expect(themeChoice("gather.lang=en; gather.theme=dark")).toBe("dark");
    expect(themeChoice("gather.theme=light; gather.lang=en")).toBe("light");
  });
});

/** Just enough of a browser for the <head> script. */
function browser(cookie: string, deviceIsDark: boolean) {
  const page = new EventTarget();
  const device = Object.assign(new EventTarget(), { matches: deviceIsDark });
  const html = {
    dataset: {} as { theme?: string; palette?: string; look?: string; lettering?: string; material?: string },
  };
  const bars = { name: "", content: "" };
  vi.stubGlobal("window", page);
  vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
  vi.stubGlobal("matchMedia", () => device);
  vi.stubGlobal("document", { cookie, documentElement: html, createElement: () => bars, head: { prepend: () => {} } });
  runInThisContext(THEME_SCRIPT);
  return {
    shows: () => [html.dataset.theme, bars.content],
    palette: () => html.dataset.palette,
    look: () => html.dataset.look,
    lettering: () => html.dataset.lettering,
    material: () => html.dataset.material,
    setDevice(dark: boolean) {
      device.matches = dark;
      device.dispatchEvent(new Event("change"));
    },
  };
}

describe("the theme on the page", () => {
  const LIGHT = ["light", THEME_COLORS.green.light];
  const DARK = ["dark", THEME_COLORS.green.dark];
  afterEach(() => vi.unstubAllGlobals());

  it("follows the device, also when it changes", () => {
    const page = browser("gather.lang=en", true);
    expect(page.shows()).toEqual(DARK);
    page.setDevice(false);
    expect(page.shows()).toEqual(LIGHT);
  });

  it("keeps a saved choice whatever the device says", () => {
    const page = browser("gather.lang=en; gather.theme=light", true);
    expect(page.shows()).toEqual(LIGHT);
    page.setDevice(true);
    expect(page.shows()).toEqual(LIGHT);
  });

  it("changes at once when someone picks, and tells the switch", () => {
    const page = browser("", false);
    const listener = vi.fn();
    const stop = onThemeChoice(listener);
    saveThemeChoice("dark");
    expect(page.shows()).toEqual(DARK);
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    saveThemeChoice("system");
    expect(page.shows()).toEqual(LIGHT);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("has the wedding's colours seen last, in light and dark", () => {
    const page = browser("gather.lang=en; gather.palette=blue", false);
    expect(page.palette()).toBe("blue");
    expect(shownPalette()).toBe("blue");
    expect(page.shows()).toEqual(["light", THEME_COLORS.blue.light]);
    page.setDevice(true);
    expect(page.shows()).toEqual(["dark", THEME_COLORS.blue.dark]);
  });

  it("is green until the colours are known, then changes at once", () => {
    const page = browser("gather.palette=pink", false);
    expect([page.palette(), shownPalette()]).toEqual(["green", "green"]);
    showPalette("red");
    expect([page.palette(), shownPalette()]).toEqual(["red", "red"]);
    expect(page.shows()).toEqual(["light", THEME_COLORS.red.light]);
  });

  it("has the wedding's look seen last, the default for an unknown one, and changes both at once", () => {
    const page = browser("gather.look=save-the-date; gather.palette=red", false);
    expect([page.look(), shownLook()]).toEqual(["save-the-date", "save-the-date"]);
    expect(browser("gather.look=cactus", false).look()).toBe("vine-numbers");

    const other = browser("gather.look=vine", false);
    showLook("plain");
    expect([other.look(), shownLook()]).toEqual(["plain", "plain"]);
    // Somebody signs up, with no wedding yet.
    showAppearance();
    expect([other.look(), other.palette()]).toEqual(["vine-numbers", "green"]);
  });

  it("writes titles in calligraphic letters only when they were picked, whatever the look", () => {
    const page = browser("gather.look=save-the-date", false);
    expect([page.lettering(), shownLettering()]).toEqual(["simple", "simple"]);
    showLettering("script");
    expect([page.look(), page.lettering(), shownLettering()]).toEqual(["save-the-date", "script", "script"]);
    showLook("leaves");
    expect([page.look(), page.lettering()]).toEqual(["leaves", "script"]);
    for (const more of ["script-more", "script-all"] as const) {
      showLettering(more);
      expect([page.look(), page.lettering(), shownLettering()]).toEqual(["leaves", more, more]);
    }
    showLettering("simple");
    expect([page.look(), page.lettering()]).toEqual(["leaves", "simple"]);
    // The next page load has it before the first paint.
    expect(browser("gather.lang=en; gather.look=vine.script; gather.palette=red", false).lettering()).toBe("script");
    expect(browser("gather.look=vine.script-all.watercolour", false).lettering()).toBe("script-all");
    showAppearance("red", "vine");
    expect(shownLettering()).toBe("simple");
  });

  it("has the wedding's material with any look and lettering", () => {
    const page = browser("gather.look=save-the-date", false);
    expect([page.material(), shownMaterial()]).toEqual(["smooth", "smooth"]);
    showMaterial("watercolour");
    expect([page.look(), page.lettering(), page.material()]).toEqual(["save-the-date", "simple", "watercolour"]);
    showLettering("script");
    showLook("vine");
    expect([page.look(), page.lettering(), page.material()]).toEqual(["vine", "script", "watercolour"]);
    // The next page load has all three.
    const next = browser("gather.look=leaves.script.watercolour", false);
    expect([next.look(), next.lettering(), next.material()]).toEqual(["leaves", "script", "watercolour"]);
    showMaterial("smooth");
    expect([next.look(), next.lettering(), next.material()]).toEqual(["leaves", "script", "smooth"]);
  });
});

it("a page in a frame hears about a choice made around it, and again once Safari shows it the new cookies", () => {
  vi.useFakeTimers();
  const inside = new EventTarget();
  vi.stubGlobal("window", inside);
  const heard = vi.fn();
  const quiet = onThemeChoice(heard);
  tellFrame({ contentWindow: inside } as unknown as HTMLIFrameElement);
  tellFrame(null);
  expect(heard).toHaveBeenCalledTimes(1);
  vi.runAllTimers();
  expect(heard).toHaveBeenCalledTimes(2);
  quiet();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
