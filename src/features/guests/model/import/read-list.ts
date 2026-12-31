/** A pasted list as guests to add. What isn't understood goes to a guest's notes, so nothing is lost unseen. */
import { MAX_CHILDREN, MAX_DIET_LENGTH } from "@/shared/domain/enums";
import type { ImportedGuest } from "@/shared/domain/schemas/guest-import";
import { t } from "@/shared/i18n";

import { foldText } from "@/shared/domain/search";
import { isPhone } from "./columns";
import { readNameCell } from "./name-cell";
import { readAnswer, readMenu, readSide, readType, type ColumnKind } from "./words";

/** What holds for every guest the list says nothing else about. */
export type Defaults = Pick<
  ImportedGuest,
  "guest_type" | "guest_side" | "menu_type" | "attends_church" | "attends_city_hall"
>;

/** One guest read from the list, with their plus-one. */
export interface ReadGuest {
  /** Where it stands in the list, from 1. */
  line: number;
  guest: ImportedGuest;
  /** Why it can't be added as it is; null when it can. */
  problem: string | null;
}

/** Longer than this isn't a name, but a sentence. */
const LONGEST_NAME = 120;

/** What a row says, by the kind of its columns; two columns of names (first and last) make one. */
function saidIn(row: string[], kinds: ColumnKind[]): (kind: ColumnKind) => string {
  return (kind) =>
    row
      .filter((cell, at) => cell && kinds[at] === kind)
      .join(kind === "notes" ? "; " : " ")
      .trim();
}

/** Spreadsheets take a phone number for a number, and drop its first zero. */
const withFirstZero = (phone: string) => (/^7\d{8}$/.test(phone) ? `0${phone}` : phone);

/** "Prieteni:" or "Partea miresei" alone on a line: about everyone under it. Null for a guest. */
function headingOf(row: string[]): Partial<Defaults> | null {
  const [text = "", ...others] = row.filter(Boolean);
  if (others.length > 0) return null;
  const words = text.replace(/:$/, "");
  const side = readSide(words);
  if (side && side !== "none") return { guest_side: side };
  const type = readType(words);
  if (type && type !== "bride" && type !== "groom") return { guest_type: type };
  return text.endsWith(":") ? {} : null;
}

/** Reads a cell as one of the values; what it says otherwise becomes a note. */
function valueIn<Value>(text: string, read: (text: string) => Value | undefined, otherwise: Value, notes: string[]) {
  const value = read(text);
  if (text && value === undefined) notes.push(text);
  return value ?? otherwise;
}

function phoneIn(text: string, notes: string[]): string | null {
  if (!text) return null;
  if (isPhone(text)) return withFirstZero(text.replaceAll("/", " "));
  notes.push(text);
  return null;
}

function childrenIn(text: string, fromName: number, notes: string[]): number {
  const children = text ? Number.parseInt(text, 10) : fromName;
  if (Number.isInteger(children) && children >= 0 && children <= MAX_CHILDREN) return children;
  notes.push(t("Children: {n}", { n: text || fromName }));
  return 0;
}

/** Their allergies or diet, and the notes: one too long for the restaurant's lists goes with those. */
function dietIn(text: string, notes: string[]): Pick<ImportedGuest, "diet" | "notes"> {
  const fits = text.length <= MAX_DIET_LENGTH;
  return { diet: fits && text ? text : null, notes: [...notes, ...(fits ? [] : [text])].join("; ") || null };
}

/** The plus-one's name; a "da" there only says that somebody comes along. */
function partnerIn(text: string, notes: string[]): string | null {
  const answer = readAnswer(text);
  if (answer === "yes") notes.push("+1");
  return answer ? null : readNameCell(text).name || null;
}

function problemOf(name: string, tooMany: boolean, isOfCouple: boolean): string | null {
  if (!name) return t("There is no name on this line.");
  if (tooMany) return t("There are more than two names here. Write each one, or each pair, on a line of its own.");
  if (name.length > LONGEST_NAME) return t("This is too long for a name.");
  return isOfCouple ? t("The bride and groom are added together, from Add guest.") : null;
}

function readRow(row: string[], kinds: ColumnKind[], defaults: Defaults, line: number): ReadGuest {
  const said = saidIn(row, kinds);
  const cell = readNameCell(said("name"));
  const notes = [said("notes"), ...cell.notes].filter(Boolean);
  const type = valueIn(said("guest_type"), readType, defaults.guest_type, notes);
  const side = valueIn(said("guest_side"), readSide, defaults.guest_side, notes);
  const isOfCouple = type === "bride" || type === "groom";
  const partner = partnerIn(said("partner"), notes) ?? cell.partner;
  const menu_type = valueIn(said("menu_type"), readMenu, defaults.menu_type, notes);
  const guest: ImportedGuest = {
    name: cell.name,
    guest_type: isOfCouple ? defaults.guest_type : type,
    guest_side: side === "none" ? defaults.guest_side : side,
    menu_type,
    attends_church: defaults.attends_church,
    attends_city_hall: defaults.attends_city_hall,
    phone: phoneIn(said("phone") || (cell.phone ?? ""), notes),
    children_count: childrenIn(said("children"), cell.children, notes),
    rsvp_status: valueIn(said("rsvp_status"), readAnswer, "pending", notes),
    partner: partner ? { name: partner, phone: null, menu_type: defaults.menu_type, diet: null } : null,
    ...dietIn(said("diet"), notes),
  };
  return { line, guest, problem: problemOf(cell.name, cell.tooMany, isOfCouple) };
}

const sameName = (one: string | undefined, other: string) => one !== undefined && foldText(one) === foldText(other);

/** The app's own list has a row for each of two who come together: the second one's goes with the first. */
function pairedUp(read: ReadGuest[]): ReadGuest[] {
  const kept: ReadGuest[] = [];
  for (const row of read) {
    const { name, partner, phone, menu_type, children_count, diet } = row.guest;
    const first = kept.find(
      ({ guest }) => sameName(guest.partner?.name, name) && (!partner || sameName(partner.name, guest.name)),
    );
    if (!first?.guest.partner) kept.push(row);
    else {
      Object.assign(first.guest.partner, { phone, menu_type, diet });
      first.guest.children_count = Math.min(MAX_CHILDREN, first.guest.children_count + children_count);
    }
  }
  return kept;
}

export function readGuests(rows: string[][], kinds: ColumnKind[], defaults: Defaults): ReadGuest[] {
  let under: Partial<Defaults> = {};
  const read: ReadGuest[] = [];
  rows.forEach((row, at) => {
    const heading = headingOf(row);
    if (heading) under = heading;
    else read.push(readRow(row, kinds, { ...defaults, ...under }, at + 1));
  });
  return pairedUp(read);
}
