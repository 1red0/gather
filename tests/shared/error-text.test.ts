/** What a screen says when something fails. */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { isNoConnection, reach } from "@/shared/client/connection";
import { errorText, failedWith } from "@/shared/client/error-text";
import { HttpError, refuse } from "@/shared/errors";
import { DEFAULT_LANG, setCurrentLang } from "@/shared/i18n";

beforeAll(() => setCurrentLang("ro"));
afterEach(() => vi.unstubAllGlobals());
afterAll(() => setCurrentLang(DEFAULT_LANG));

const OTHERWISE = "Lista nu a putut fi încărcată.";

describe("why something failed", () => {
  it("is the server's reason, in the person's language", () => {
    expect(errorText(refuse(422, "noSuchTable"), OTHERWISE)).toBe("Masa aleasă nu există");
    // One without a code is for whoever calls the API: better in English than hidden.
    expect(errorText(new HttpError(422, "Something unexpected"), OTHERWISE)).toBe("Something unexpected");
  });

  it("is said in the app's words when the server gave no reason", () => {
    // The app's own mistake, in the browser's English.
    expect(errorText(new TypeError("x is not a function"), OTHERWISE)).toBe(OTHERWISE);
    expect(errorText(new Error(""), OTHERWISE)).toBe(OTHERWISE);
    expect(errorText("odd", OTHERWISE)).toBe(OTHERWISE);
    expect(errorText(new TypeError("x is undefined"))).toBe("Cererea nu a putut fi finalizată.");
  });

  it("is the internet when no answer came, and what to do about it", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    const lost: unknown = await reach("/api/v1/tasks").catch((error: unknown) => error);
    expect(isNoConnection(lost)).toBe(true);
    expect(isNoConnection(refuse(500, "serverError"))).toBe(false);
    expect(errorText(lost, OTHERWISE)).toBe(`Conexiunea la internet lipsește sau e prea slabă. ${OTHERWISE}`);
    expect(errorText(lost, OTHERWISE, "Încearcă iar.")).toMatch(/Încearcă iar\.$/);
  });

  it("can be told apart from other refusals", () => {
    expect(failedWith(refuse(422, "wrongPassword"), "wrongPassword")).toBe(true);
    expect(failedWith(refuse(422, "samePassword"), "wrongPassword")).toBe(false);
    expect(failedWith(null, "wrongPassword")).toBe(false);
  });
});
