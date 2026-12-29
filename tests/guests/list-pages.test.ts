/** The guest list's order, and its pages. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { pageNumbers, pageOf } from "@/shared/client/pages";
import { weddingPartyFirst } from "@/features/guests/model/pairs";
import { setCurrentLang } from "@/shared/i18n";
import { aGuest } from "../support/records";

afterEach(() => {
  setCurrentLang("ro");
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the guest list's order and pages", () => {
  it("puts the bride, the groom and the godparents first and keeps the others' order", () => {
    const guests = (["friend", "godparent", "groom", "family", "godparent", "bride", "friend"] as const).map(
      (guest_type, index) => aGuest({ id: index + 1, guest_type }),
    );
    expect(weddingPartyFirst(guests).map(({ id }) => id)).toEqual([6, 3, 2, 5, 1, 4, 7]);
  });

  it("cuts a list into pages and stays inside it", () => {
    const list = Array.from({ length: 51 }, (_, index) => index + 1);
    expect(pageOf(list, 1, 25)).toMatchObject({ page: 1, pages: 3, from: 1, to: 25 });
    expect(pageOf(list, 3, 25)).toEqual({ items: [51], page: 3, pages: 3, from: 51, to: 51 });
    // The only guest of the last page was deleted.
    expect(pageOf(list.slice(0, 50), 3, 25)).toMatchObject({ page: 2, pages: 2, from: 26, to: 50 });
    expect(pageOf([], 1, 25)).toEqual({ items: [], page: 1, pages: 1, from: 0, to: 0 });
  });
});

describe("the page numbers under a list", () => {
  it("shows every page up to seven, then the ends and the pages around the current one", () => {
    expect(pageNumbers(2, 3)).toEqual([1, 2, 3]);
    expect(pageNumbers(7, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(pageNumbers(4, 12)).toEqual([1, 2, 3, 4, 5, null, 12]);
    expect(pageNumbers(5, 12)).toEqual([1, null, 4, 5, 6, null, 12]);
    expect(pageNumbers(9, 12)).toEqual([1, null, 8, 9, 10, 11, 12]);
  });
});
