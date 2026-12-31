/** The examples beside the import field: each one is read as it says, in both languages. */
import { afterEach, describe, expect, it } from "vitest";

import { rowsOf } from "@/features/guests/model/import/cells";
import { columnsOf } from "@/features/guests/model/import/columns";
import { exampleCsv } from "@/features/guests/model/import/example-file";
import { aboveNames, besideName, inColumns } from "@/features/guests/model/import/examples";
import { readGuests, type Defaults } from "@/features/guests/model/import/read-list";
import { LANGS, setCurrentLang, t } from "@/shared/i18n";

const DEFAULTS: Defaults = {
  guest_type: "family",
  guest_side: "both",
  menu_type: "standard",
  attends_church: true,
  attends_city_hall: false,
};

function read(text: string) {
  const { rows, kinds } = columnsOf(rowsOf(text));
  return readGuests(rows, kinds, DEFAULTS).map(({ guest }) => guest);
}

afterEach(() => setCurrentLang("ro"));

describe.each(LANGS)("the examples of a list, in %s", (lang) => {
  it("are read beside a name and above the names", () => {
    setCurrentLang(lang);
    const [children = "", note = ""] = besideName().examples.map(([, text]) => text);
    expect(read(`${children}\n${note}`)).toMatchObject([
      { name: "Ana Pop", children_count: 2 },
      { name: "Ana Pop", notes: /\((.*)\)/.exec(note)?.[1] },
    ]);
    const [side = "", type = ""] = aboveNames().examples.map(([, text]) => text);
    expect(read(`${side}\nEva Rus\n${type}\nIon Dinu`)).toMatchObject([
      { name: "Eva Rus", guest_side: "bride" },
      { name: "Ion Dinu", guest_type: "friend" },
    ]);
  });

  it("are read in columns with their headings", () => {
    setCurrentLang(lang);
    const { examples } = inColumns();
    const sheet = [
      [t("Name"), ...examples.map(([about]) => about)],
      ["Eva Rus", ...examples.map(([, text]) => text)],
    ];
    expect(read(sheet.map((row) => row.join("\t")).join("\n"))).toMatchObject([
      {
        name: "Eva Rus",
        partner: { name: "Dan Pop" },
        menu_type: "vegetarian",
        rsvp_status: "yes",
        diet: t("gluten-free"),
        notes: null,
      },
    ]);
  });

  it("are read from the example file, with nothing left over as a note", () => {
    setCurrentLang(lang);
    expect(read(exampleCsv())).toMatchObject([
      {
        name: "Ana Exemplu",
        partner: { name: "Dan Exemplu" },
        phone: "0700 000 001",
        guest_type: "family",
        guest_side: "bride",
        children_count: 2,
        rsvp_status: "yes",
        notes: null,
      },
      { name: "Eva Model", guest_type: "friend", menu_type: "vegetarian", diet: t("gluten-free"), notes: null },
      { name: "Ion Model", guest_side: "groom", children_count: 1, rsvp_status: "pending", notes: t("by train") },
      { name: "Radu Probă", guest_side: "both", rsvp_status: "no", notes: null },
    ]);
  });
});
