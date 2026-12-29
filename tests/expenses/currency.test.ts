import { afterEach, describe, expect, it, vi } from "vitest";

import { currencyChoice, onCurrencyChoice, saveCurrencyChoice } from "@/shared/client/currency";

afterEach(() => vi.unstubAllGlobals());

describe("the currency amounts are shown in", () => {
  it("is RON until someone picks the euro", () => {
    expect(currencyChoice("")).toBe("RON");
    expect(currencyChoice("gather.lang=en; gather.currency=USD")).toBe("RON");
    expect(currencyChoice("gather.lang=en; gather.currency=EUR; gather.theme=dark")).toBe("EUR");
  });

  it("is saved for every page, and tells the amounts on screen", () => {
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("document", { cookie: "" });
    const listener = vi.fn();
    const stop = onCurrencyChoice(listener);
    saveCurrencyChoice("EUR");
    expect(document.cookie).toContain("path=/");
    expect(currencyChoice(document.cookie)).toBe("EUR");
    stop();
    saveCurrencyChoice("RON");
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
