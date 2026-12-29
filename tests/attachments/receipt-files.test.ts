/** The receipts' files in the browser. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { fitPhoto, kindOf, newPaymentIds } from "@/features/attachments/model/attachments";
import { setCurrentLang } from "@/shared/i18n";

afterEach(() => {
  setCurrentLang("ro");
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("receipt files", () => {
  it("knows photos, PDFs and Word documents by type or extension", () => {
    expect(kindOf({ name: "IMG_1.HEIC", type: "" })).toBe("photo");
    expect(kindOf({ name: "poza.avif", type: "image/avif" })).toBe("photo");
    expect(kindOf({ name: "bon.JPEG", type: "" })).toBe("photo");
    expect(kindOf({ name: "Contract.PDF", type: "" })).toBe("application/pdf");
    expect(kindOf({ name: "oferta.doc", type: "application/msword" })).toBe("application/msword");
    expect(kindOf({ name: "virus.exe", type: "application/octet-stream" })).toBeNull();
    expect(kindOf({ name: "script.svg", type: "image/svg+xml" })).toBeNull();
  });

  it("shrinks big photos to 2500 px and never enlarges", () => {
    expect(fitPhoto(4032, 3024)).toEqual({ width: 2500, height: 1875 });
    expect(fitPhoto(3000, 6000)).toEqual({ width: 1250, height: 2500 });
    expect(fitPhoto(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("matches new payments to their ids in the order they were added, not by date", () => {
    // The API lists payments by date: 12 was added first but paid later.
    expect(newPaymentIds([{ id: 13 }, { id: 5 }, { id: 12 }], [5, undefined, undefined])).toEqual([12, 13]);
  });
});
