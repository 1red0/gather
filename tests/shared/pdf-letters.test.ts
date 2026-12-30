/** The small PDF fonts: they print the app's own texts, and other alphabets get the whole ones. */
import fontkit from "@pdf-lib/fontkit";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ro } from "@/shared/i18n/ro";
import { hasCommonLetters } from "@/shared/pdf/letters";
import { clean } from "@/shared/pdf/words";
import { fontFile } from "../support/pdf";

const lettersOf = (file: string) => new Set(fontkit.create(fontFile(file)).characterSet);

describe("the small PDF fonts", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(["DejaVuSans", "DejaVuSans-Bold"])("have every common letter of %s", (name) => {
    const small = lettersOf(`${name}-common.ttf`);
    const common = [...lettersOf(`${name}.ttf`)].filter((code) => hasCommonLetters(String.fromCodePoint(code)));
    expect(common.filter((code) => !small.has(code))).toEqual([]);
    expect(common.length).toBeGreaterThan(1000);
  });

  it("print every text of the app, in both languages", () => {
    const texts = Object.entries(ro).flat().map(String);
    expect(texts.filter((text) => !hasCommonLetters(text) && !/[↻↺↕⋯▲▼]/.test(text))).toEqual([]);
  });

  it("are used unless a name needs another alphabet", async () => {
    vi.resetModules();
    const { loadPdfAssets } = await import("@/shared/pdf/files");
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (address: string) => {
      asked.push(address);
      return new Response("font");
    });
    await loadPdfAssets({ guests: [{ name: "Ștefan Țurcanu" }] });
    await loadPdfAssets({ guests: [{ name: "Zoë Łuczak" }] });
    expect(asked).toEqual(["/fonts/DejaVuSans-common.ttf", "/fonts/DejaVuSans-Bold-common.ttf"]);
    await loadPdfAssets({ guests: [{ name: "ნინო" }] });
    expect(asked.slice(2)).toEqual(["/fonts/DejaVuSans.ttf", "/fonts/DejaVuSans-Bold.ttf"]);
  });

  it("get letters with their accents in one piece", () => {
    expect(clean("S\u0326tefan")).toBe("Ștefan");
  });
});
