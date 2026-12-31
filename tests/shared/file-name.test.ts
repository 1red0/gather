import { describe, expect, it } from "vitest";

import { downloadName } from "@/shared/domain/file-name";

describe("a downloaded file's name", () => {
  it("says what it is, whose wedding and its day, in the reader's language", () => {
    const about = { wedding: "Nunta Ștefania & Matei!", date: "2027-05-08" };
    expect(downloadName("mese", { ...about, lang: "ro" }, "pdf")).toBe("mese-nunta-stefania-matei-8-mai-2027.pdf");
    expect(downloadName("tables", { ...about, lang: "en" }, "csv")).toBe("tables-nunta-stefania-matei-8-may-2027.csv");
  });

  it("leaves out what isn't known, and cuts a very long name", () => {
    expect(downloadName("mese", { lang: "ro", wedding: " ❤ ", date: null }, "pdf")).toBe("mese.pdf");
    const long = downloadName("mese", { lang: "ro", wedding: "Nunta noastră ".repeat(9) }, "pdf");
    expect(long.length).toBeLessThanOrEqual(70);
    expect(long).toMatch(/[a-z]\.pdf$/);
  });

  it("keeps other alphabets", () => {
    expect(downloadName("mese", { lang: "ro", wedding: "Олена" }, "pdf")).toBe("mese-олена.pdf");
  });
});
