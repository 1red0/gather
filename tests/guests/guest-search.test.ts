/** The name search behind the plus-one picker. */
import { describe, expect, it } from "vitest";

import { foldText, searchGuests } from "@/features/guests/model/guest-search";

const guests = [
  { id: 1, name: "Ștefan Popescu" },
  { id: 2, name: "Ana-Maria Ionescu" },
  { id: 3, name: "Andrei Țurcanu" },
  { id: 4, name: "Ioana Stan" },
  { id: 5, name: "Mihai Andreescu" },
  { id: 6, name: "ana popa" },
];
const names = (query: string) => searchGuests(guests, query).map((guest) => guest.name);

describe("foldText", () => {
  it("drops case, Romanian diacritics and extra spaces", () => {
    expect(foldText("  ȘTEFAN   Țurcanu ")).toBe("stefan turcanu");
    expect(foldText("Ăâî Șș Țț şţ")).toBe("aai ss tt st");
  });
});

describe("searchGuests", () => {
  it("lists everyone by name for an empty query", () => {
    // Romanian collation: punctuation is ignored and Ș sorts after S.
    expect(names("")).toEqual([
      "ana popa",
      "Ana-Maria Ionescu",
      "Andrei Țurcanu",
      "Ioana Stan",
      "Mihai Andreescu",
      "Ștefan Popescu",
    ]);
    expect(names("   ")).toHaveLength(guests.length);
  });

  it("matches without diacritics or case", () => {
    expect(names("stefan")).toEqual(["Ștefan Popescu"]);
    expect(names("TURC")).toEqual(["Andrei Țurcanu"]);
    expect(names("Ștefan")).toEqual(["Ștefan Popescu"]);
  });

  it("matches words in any order", () => {
    expect(names("popescu stefan")).toEqual(["Ștefan Popescu"]);
    expect(names("stan ioana")).toEqual(["Ioana Stan"]);
  });

  it("puts names starting with the query first, then word starts, then the rest", () => {
    // "Andrei Țurcanu" starts with "andre"; "Mihai Andreescu" has a word that does.
    expect(names("andre")).toEqual(["Andrei Țurcanu", "Mihai Andreescu"]);
    // "ana popa" and "Ana-Maria" start with "ana"; "Ioana" only contains it.
    expect(names("ana")).toEqual(["ana popa", "Ana-Maria Ionescu", "Ioana Stan"]);
  });

  it("finds nothing when a word does not match", () => {
    expect(names("stefan ionescu")).toEqual([]);
    expect(names("xyz")).toEqual([]);
  });

  it("does not change the list it is given", () => {
    const copy = [...guests];
    searchGuests(guests, "");
    expect(guests).toEqual(copy);
  });
});
