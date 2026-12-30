/** Amounts typed the way Romanians write them, and one way of showing them in each language. */
import { afterEach, describe, expect, it } from "vitest";

import { amountProblem, formatAmount, formatRate, readAmount, typedAmount } from "@/shared/client/money";
import { setCurrentLang } from "@/shared/i18n";

afterEach(() => setCurrentLang("ro"));

/** Intl puts a no-break space between the amount and the currency. */
const plain = (text: string) => text.replace(/\s/g, " ");

describe("a typed amount", () => {
  it.each([
    ["5.000", 5000],
    ["30.000,50", 30_000.5],
    ["30,000.50", 30_000.5],
    ["1.250.000", 1_250_000],
    ["5,000", 5000],
    ["5 000", 5000],
    ["30000 lei", 30_000],
    ["90,5", 90.5],
    ["90.50", 90.5],
    ["12,", 12],
    ["0,5", 0.5],
    ["5000", 5000],
  ])("%s is %d", (typed, amount) => expect(readAmount(typed)).toBe(amount));

  it("isn't guessed when it can't be read", () => {
    for (const typed of ["0,001", "1234.567", "5.00.000", "-5", "abc", "1e6", "lei"])
      expect(readAmount(typed), typed).toBeNaN();
    expect(readAmount("  ")).toBeNull();
  });

  it("is refused with a reason when it can't be saved", () => {
    expect(amountProblem("5.000,50")).toBeNull();
    expect(amountProblem("")).toBeNull();
    expect(amountProblem("0,001")).toContain("5.000,50");
    expect(amountProblem("1000000000000")).toBe("Cel mult 10.000.000.");
    expect(amountProblem("0")).toBeNull();
    expect(amountProblem("0", true)).toBe("Completează o sumă mai mare decât 0.");
  });

  it.each(["ro", "en"] as const)("starts from the saved one and is read back the same in %s", (lang) => {
    setCurrentLang(lang);
    for (const saved of [5000, 90.5, 1234.56, 0]) expect(readAmount(typedAmount(saved))).toBe(saved);
    expect(typedAmount(null)).toBe("");
    // Saved with thousandths before the app read amounts itself: they mustn't come back as thousands.
    expect(readAmount(typedAmount(5.349))).toBe(5.35);
  });
});

it("amounts and rates are written the way each language writes them", () => {
  expect([plain(formatAmount(5000, "RON")), plain(formatAmount(1000, "EUR"))]).toEqual(["5.000,00 RON", "1.000,00 €"]);
  expect(formatRate(5.3491)).toBe("5,3491");
  setCurrentLang("en");
  expect([plain(formatAmount(5000, "RON")), formatAmount(1000, "EUR")]).toEqual(["RON 5,000.00", "€1,000.00"]);
  expect(formatRate(5.3491)).toBe("5.3491");
});
