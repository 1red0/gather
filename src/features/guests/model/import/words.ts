/** The words people write in a guest list, in Romanian and English, without diacritics (see foldText). */
import type { GuestSide, GuestType, MenuType, RsvpStatus } from "@/shared/domain/enums";

import { foldText } from "@/shared/domain/search";

/** What a column of a list holds; a column of any other kind isn't imported. */
export type ColumnKind =
  | "name"
  | "partner"
  | "phone"
  | "guest_type"
  | "guest_side"
  | "menu_type"
  | "children"
  | "rsvp_status"
  | "diet"
  | "notes"
  | "skip";

type Words<Value extends string> = Partial<Record<Value, readonly string[]>>;

const TYPES: Words<GuestType> = {
  family: ["family", "familie", "familia", "ruda", "rude", "neam", "neamuri"],
  friend: ["friend", "friends", "prieten", "prietena", "prieteni", "coleg", "colega", "colegi", "vecin", "vecini"],
  godparent: ["godparent", "godparents", "nas", "nasa", "nasi", "nasii", "nas/nasa"],
  bride: ["bride", "mireasa"],
  groom: ["groom", "mire", "mirele"],
};

const SIDES: Words<GuestSide> = {
  bride: ["bride", "bride's side", "mireasa", "miresei", "partea miresei", "din partea miresei"],
  groom: ["groom", "groom's side", "mire", "mirele", "mirelui", "partea mirelui", "din partea mirelui"],
  both: ["both", "both sides", "ambele", "ambele parti", "ambii", "amandoi", "comun", "comuni"],
};

const MENUS: Words<MenuType> = {
  standard: ["standard", "normal", "carne", "cu carne", "meat"],
  vegetarian: ["vegetarian", "vegetariana", "vegetarieni", "veg"],
};

const ANSWERS: Words<RsvpStatus> = {
  yes: ["yes", "da", "vin", "vine", "confirmat", "confirmata", "coming"],
  no: ["no", "nu", "nu vin", "nu vine", "not coming"],
  pending: ["pending", "fara raspuns", "awaiting reply", "asteptam", "nu stiu", "?"],
};

const HEADINGS: Words<ColumnKind> = {
  name: [
    "name",
    "full name",
    "first name",
    "last name",
    "guest",
    "guests",
    "nume",
    "numele",
    "prenume",
    "nume complet",
    "nume si prenume",
    "nume prenume",
    "invitat",
    "invitati",
  ],
  partner: ["plus-one / partner", "plus-one", "plus one", "partner", "insotitor", "insotitor / partener"].concat(
    "insotitoare",
    "partener",
    "partenera",
    "pereche",
    "vine cu",
    "sot",
    "sotie",
    "sot/sotie",
    "+1",
  ),
  phone: ["phone", "phone number", "telefon", "nr telefon", "numar telefon", "numar de telefon", "tel", "mobil"],
  guest_type: ["type", "guest type", "tip", "tip invitat", "categorie", "relatie"],
  guest_side: ["side", "parte", "partea", "din partea", "din partea cui"],
  menu_type: ["menu", "meniu", "tip meniu"],
  children: ["children", "copii", "nr copii", "numar copii", "numar de copii"],
  rsvp_status: ["rsvp", "answer", "raspuns", "confirmare", "confirmat", "vine"],
  diet: ["allergies or diet", "allergies", "diet", "alergii sau dieta", "alergii", "alergii / dieta", "dieta"],
  notes: ["notes", "note", "notite", "observatii", "mentiuni", "detalii"],
  skip: [
    "nr",
    "nr crt",
    "#",
    "crt",
    "id",
    "table",
    "masa",
    "church",
    "biserica",
    "city hall",
    "primarie",
    "gift",
  ].concat("dar", "children's menus", "meniuri copii", "guest's message", "mesajul invitatului"),
};

/** Reads a word as one of the values; undefined when it says something else. */
function reader<Value extends string>(words: Words<Value>): (text: string) => Value | undefined {
  const values = new Map(
    Object.entries<readonly string[] | undefined>(words).flatMap(([value, list]) =>
      (list ?? []).map((word) => [word, value as Value] as const),
    ),
  );
  return (text) => values.get(foldText(text));
}

export const readType = reader(TYPES);
export const readSide = reader(SIDES);
export const readMenu = reader(MENUS);
export const readAnswer = reader(ANSWERS);

const headingWord = reader(HEADINGS);
/** "Nr. telefon:" is the same heading as "nr telefon". */
export const readHeading = (text: string) => headingWord(text) ?? headingWord(text.replace(/[.:*]/g, ""));
