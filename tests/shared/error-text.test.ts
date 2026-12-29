/** What a screen says when something fails. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { errorText, failedWith } from "@/shared/client/error-text";
import { HttpError, refuse } from "@/shared/errors";
import { DEFAULT_LANG, setCurrentLang } from "@/shared/i18n";

beforeAll(() => setCurrentLang("ro"));
afterAll(() => setCurrentLang(DEFAULT_LANG));

const OTHERWISE = "Lista nu a putut fi încărcată.";

describe("why something failed", () => {
  it("is the server's reason, in the person's language", () => {
    expect(errorText(refuse(422, "noSuchTable"), OTHERWISE)).toBe("Masa aleasă nu există");
    // One without a code is for whoever calls the API: better in English than hidden.
    expect(errorText(new HttpError(422, "Something unexpected"), OTHERWISE)).toBe("Something unexpected");
  });

  it("is said in the app's words when the server can't be reached or gave no reason", () => {
    // What fetch throws, in the browser's own English.
    expect(errorText(new TypeError("Failed to fetch"), OTHERWISE)).toBe(OTHERWISE);
    expect(errorText(new Error(""), OTHERWISE)).toBe(OTHERWISE);
    expect(errorText("odd", OTHERWISE)).toBe(OTHERWISE);
    expect(errorText(new TypeError("Load failed"))).toBe("Cererea nu a putut fi finalizată.");
  });

  it("can be told apart from other refusals", () => {
    expect(failedWith(refuse(422, "wrongPassword"), "wrongPassword")).toBe(true);
    expect(failedWith(refuse(422, "samePassword"), "wrongPassword")).toBe(false);
    expect(failedWith(null, "wrongPassword")).toBe(false);
  });
});
