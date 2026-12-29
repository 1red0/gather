/** What a screen says when something fails. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { errorText, failedWith } from "@/shared/client/error-text";
import { DEFAULT_LANG, setCurrentLang } from "@/shared/i18n";

beforeAll(() => setCurrentLang("ro"));
afterAll(() => setCurrentLang(DEFAULT_LANG));

const OTHERWISE = "Lista nu a putut fi încărcată.";

describe("why something failed", () => {
  it("is the server's reason, in the person's language", () => {
    expect(errorText(new Error("The request could not be completed."), OTHERWISE)).toBe(
      "Cererea nu a putut fi finalizată.",
    );
  });

  it("is said in the app's words when the server can't be reached or gave no reason", () => {
    // What fetch throws, in the browser's own English.
    expect(errorText(new TypeError("Failed to fetch"), OTHERWISE)).toBe(OTHERWISE);
    expect(errorText(new Error(""), OTHERWISE)).toBe(OTHERWISE);
    expect(errorText("odd", OTHERWISE)).toBe(OTHERWISE);
    expect(errorText(new TypeError("Load failed"))).toBe("Cererea nu a putut fi finalizată.");
  });

  it("can be told apart from other refusals", () => {
    expect(failedWith(new Error("Current password is incorrect"), "Current password is incorrect")).toBe(true);
    expect(failedWith(new Error("Something else"), "Current password is incorrect")).toBe(false);
    expect(failedWith(null, "")).toBe(false);
  });
});
