import { afterEach, describe, expect, it, vi } from "vitest";

import { onThemeChoice, saveThemeChoice, THEME_SCRIPT, themeChoice } from "@/lib/client/theme";
import { DARK_THEME_COLOR, PALETTE } from "@/lib/palette";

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
  const html = { dataset: {} as { theme?: string } };
  const bars = { name: "", content: "" };
  vi.stubGlobal("window", page);
  vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
  vi.stubGlobal("matchMedia", () => device);
  vi.stubGlobal("document", { cookie, documentElement: html, createElement: () => bars, head: { prepend: () => {} } });
  new Function(THEME_SCRIPT)();
  return {
    shows: () => [html.dataset.theme, bars.content],
    setDevice(dark: boolean) {
      device.matches = dark;
      device.dispatchEvent(new Event("change"));
    },
  };
}

describe("the theme on the page", () => {
  const LIGHT = ["light", PALETTE.sidebar];
  const DARK = ["dark", DARK_THEME_COLOR];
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
});
