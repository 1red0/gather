/** Reading a pasted list of guests: names from a chat, or the columns of a spreadsheet. */
import { afterEach, describe, expect, it } from "vitest";

import { rowsOf, textOf } from "@/features/guests/model/import/cells";
import { columnsOf } from "@/features/guests/model/import/columns";
import { readNameCell } from "@/features/guests/model/import/name-cell";
import { detailsOf, peopleIn, previewOf } from "@/features/guests/model/import/preview";
import { readGuests, type Defaults, type ReadGuest } from "@/features/guests/model/import/read-list";
import { readAnswer, readHeading, readMenu, readSide, readType } from "@/features/guests/model/import/words";
import { choices } from "@/features/records/model/choices";
import { setCurrentLang } from "@/shared/i18n";
import { itemAt } from "@/shared/item-at";

afterEach(() => setCurrentLang("ro"));

const DEFAULTS: Defaults = {
  guest_type: "friend",
  guest_side: "both",
  menu_type: "standard",
  attends_church: true,
  attends_city_hall: false,
};

function read(text: string): ReadGuest[] {
  const { rows, kinds } = columnsOf(rowsOf(text));
  return readGuests(rows, kinds, DEFAULTS);
}
const names = (text: string) =>
  read(text).map(({ guest }) => (guest.partner ? `${guest.name} + ${guest.partner.name}` : guest.name));

describe("a list with a name on each line", () => {
  it("leaves out bullets, numbers, ticks and empty lines", () => {
    expect(names("1. Ana Pop\n2) Dan Ion\n\n- Eva Rus\n• Ion Dinu\n✅ Mara Stan\n12 Radu Luca\n")).toEqual([
      "Ana Pop",
      "Dan Ion",
      "Eva Rus",
      "Ion Dinu",
      "Mara Stan",
      "Radu Luca",
    ]);
  });

  it("leaves out who sent each WhatsApp message, and when", () => {
    expect(names("[12.03.2026, 10:22:01] Mara: Ana Pop\n12/03/2026, 10:23 - Mara S: Dan Ion")).toEqual([
      "Ana Pop",
      "Dan Ion",
    ]);
  });

  it("reads several names on one line", () => {
    expect(names("Ana Pop, Dan Ion, Eva Rus")).toEqual(["Ana Pop", "Dan Ion", "Eva Rus"]);
  });

  it("takes what stands above some names as being about all of them", () => {
    const guests = read("Partea miresei:\nAna Pop\nDan Ion\nPrieteni\nEva Rus\nNaveta:\nIon Dinu").map(
      ({ guest }) => guest,
    );
    expect(guests).toMatchObject([
      { name: "Ana Pop", guest_side: "bride", guest_type: "friend" },
      { name: "Dan Ion", guest_side: "bride" },
      { name: "Eva Rus", guest_side: "both", guest_type: "friend" },
      { name: "Ion Dinu", guest_side: "both" },
    ]);
  });
});

describe("what is written along with a name", () => {
  it.each([
    ["Ana și Dan Popescu", "Ana Popescu", "Dan Popescu"],
    ["Ana Rus & Dan Pop", "Ana Rus", "Dan Pop"],
    ["Ana Rus + Dan Pop", "Ana Rus", "Dan Pop"],
    ["Ana / Dan", "Ana", "Dan"],
    ["Alexandru Sima", "Alexandru Sima", null],
    ["Masa 9 - 0722 334 455", "Masa 9", null],
  ])("reads the two people in %s", (text, name, partner) => {
    expect(readNameCell(text)).toMatchObject({ name, partner, tooMany: false });
  });

  it("finds the phone, the children and the notes", () => {
    expect(readNameCell("3. Ana și Dan Pop (vin cu naveta) + 2 copii, 0722 334 455")).toEqual({
      name: "Ana Pop",
      partner: "Dan Pop",
      phone: "0722 334 455",
      children: 2,
      notes: ["vin cu naveta"],
      tooMany: false,
    });
  });

  it("notes a plus-one without a name instead of making one up", () => {
    expect(readNameCell("Ana Pop +1")).toMatchObject({ name: "Ana Pop", partner: null, notes: ["+1"] });
    expect(readNameCell("Ana Pop și soțul")).toMatchObject({ name: "Ana Pop", partner: null, notes: ["+ soțul"] });
  });

  it("asks about three names or more", () => {
    const [row] = read("Ana + Dan + Eva Pop");
    expect(row?.problem).toContain("mai mult de două nume");
  });
});

describe("the columns of a spreadsheet", () => {
  it("goes by their headings, under a title too", () => {
    const text = [
      "Invitați nuntă\t\t\t\t\t",
      "Nr.\tNume și prenume\tTelefon\tDin partea\tMeniu\tCopii",
      "1\tAna Pop\t722334455\tMireasa\tvegetarian\t2",
      "2\tDan Ion\t\tMirelui\tvegan\t",
    ].join("\n");
    expect(read(text).map(({ guest }) => guest)).toMatchObject([
      { name: "Ana Pop", phone: "0722334455", guest_side: "bride", menu_type: "vegetarian", children_count: 2 },
      { name: "Dan Ion", phone: null, guest_side: "groom", menu_type: "standard", notes: "vegan" },
    ]);
  });

  it("goes by what is in them when they have none", () => {
    const { kinds } = columnsOf(rowsOf("1;Pop;Ana;0722 334 455;da\n2;Ion;Dan;0733 444 555;nu"));
    expect(kinds).toEqual(["skip", "name", "name", "phone", "rsvp_status"]);
    const others = columnsOf(rowsOf("Ana Pop\tDan Pop\t2\trude\nEva Rus\t\t0\tprieteni\nIon Dinu\tMara Dinu\t1\trude"));
    expect(others.kinds).toEqual(["name", "partner", "children", "guest_type"]);
  });

  it("reads cells in quotes, with separators and line breaks in them", () => {
    expect(rowsOf('Nume;Note\n"Pop; Ana";"spune ""da""\nsigur"')).toEqual([
      ["Nume", "Note"],
      ["Pop; Ana", 'spune "da" sigur'],
    ]);
  });

  it("reads the app's own list back, two who come together as one row", () => {
    const text = [
      "Nume;Tip;Din partea cui;Răspuns;Meniu;Masă;Însoțitor / partener;Copii;Telefon;Alergii sau dietă;Note",
      "Ana Pop;Familie;Partea mirelui;Vin;Vegetarian;2;Dan Pop;1;0722 334 455;Alergie la nuci;la geam",
      "Dan Pop;Familie;Partea mirelui;Vin;Vegetarian;2;Ana Pop;;0733 444 555;fără gluten;",
      "Mara Stan;Mireasă;;Vin;Standard;1;;;;;",
    ].join("\n");
    const guests = read(text);
    expect(guests).toHaveLength(2);
    expect(guests[0]?.guest).toEqual({
      name: "Ana Pop",
      guest_type: "family",
      guest_side: "groom",
      menu_type: "vegetarian",
      phone: "0722 334 455",
      children_count: 1,
      rsvp_status: "yes",
      diet: "Alergie la nuci",
      notes: "la geam",
      partner: { name: "Dan Pop", phone: "0733 444 555", menu_type: "vegetarian", diet: "fără gluten" },
      attends_church: true,
      attends_city_hall: false,
    });
    expect(guests[1]?.problem).toContain("Mirii");
  });

  it.each(["ro", "en"] as const)("knows every word the app shows in %s", (lang) => {
    setCurrentLang(lang);
    const readers = { guest_type: readType, menu_type: readMenu, rsvp_status: readAnswer, guest_side: readSide };
    for (const [list, reader] of Object.entries(readers))
      for (const [value, label] of choices(list as keyof typeof readers))
        if (value !== "none") expect([label, reader(label)]).toEqual([label, value]);
  });

  it("keeps an allergy too long for the restaurant's lists in the notes", () => {
    const long = "fără lactate ".repeat(20).trim();
    expect(read(`Nume,Alergii\nAna Pop,${long}`)[0]?.guest).toMatchObject({ diet: null, notes: long });
  });

  it("keeps what it can't read in the notes", () => {
    const [row] = read("Nume,Telefon,Copii,Însoțitor\nAna Pop,la mama,15,da\nDan Ion,,,nu");
    expect(row?.guest).toMatchObject({ phone: null, children_count: 0, partner: null });
    expect(row?.guest.notes).toBe("+1; la mama; Copii: 15");
    expect(readHeading("Nr. telefon:")).toBe("phone");
  });
});

describe("a file", () => {
  it("is read as UTF-8, or as older spreadsheets save it", () => {
    expect(textOf(new TextEncoder().encode("Ștefan").buffer)).toBe("Ștefan");
    expect(textOf(new Uint8Array([0xaa, 0x74, 0x65, 0x66, 0x61, 0x6e]).buffer)).toBe("Ştefan");
  });
});

describe("the preview", () => {
  const list = read("Ana Pop\nDan Ion și Eva Ion\nana  pop\nRadu Luca, 0722 33\nMara Stan");
  const preview = (picked = new Map<number, boolean>()) => previewOf(list, [{ name: "Eva Ion" }], picked);

  it("doesn't tick who is there twice, and says why", () => {
    const rows = preview();
    expect(rows.map(({ ticked }) => ticked)).toEqual([true, false, false, true, true]);
    expect(itemAt(rows, 1).warnings).toEqual(["Există deja pe listă: Eva Ion"]);
    expect(itemAt(rows, 2).warnings).toEqual(["De două ori în listă: ana pop"]);
    expect(peopleIn(rows.filter(({ ticked }) => ticked))).toBe(3);
  });

  it("ticks them when the planner does", () => {
    expect(itemAt(preview(new Map([[2, true]])), 1).ticked).toBe(true);
  });

  it("says on a line what it understood", () => {
    const [row] = read("Nume\tMeniu\tCopii\tTelefon\tRăspuns\nAna Pop\tvegetarian\t2\t0722334455\tda");
    expect(row && detailsOf(row.guest)).toBe("Prieteni · Ambele părți · Vegetarian · 2 copii · Vin · 0722334455");
  });
});
