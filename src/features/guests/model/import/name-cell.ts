/** What people write along with a name: "3. Ana și Dan Pop (naveta) + 2 copii, 0722 334 455". */
import { foldText } from "@/shared/domain/search";
import { isPhone } from "./columns";

export interface NameCell {
  name: string;
  partner: string | null;
  phone: string | null;
  children: number;
  /** What else it says, for the guest's notes. */
  notes: string[];
  /** Three names or more, where a guest brings one plus-one. */
  tooMany: boolean;
}

/** Bullets, ticks, pictures and numbers before a name. */
const BULLET = /^(?:\p{Extended_Pictographic}|\uFE0F|\u200D|[•·*–—▪◦☐☑✓>-]|\d{1,3}(?:[.)]|\s)(?=\D))\s*/u;
const CHILDREN = /(?:\+|,|\bcu|\bsi|\bși|\bwith|\band)? ?(\d{1,2}) ?(?:copii|copil|children|child|kids)\b/iu;
const PHONE = /(?<![\p{L}\d])\+?\d(?:[ ().-]{0,2}\d){6,14}/u;
const ASIDE = /\(([^()]*)\)/;
/** "+1", for somebody whose name isn't known yet. */
const UNNAMED = /\+ ?\d{1,2}$/;
const BETWEEN_NAMES = / (?:și|şi|si|and|cu|with) |[&+/]/iu;
/** "Ana Pop și soțul": who it is stays in the notes. */
const SOMEBODY =
  /^(?:sotul|sotia|prietenul|prietena|iubitul|iubita|partenerul|partenera|husband|wife|partner|insotitor)$/;

const isPartOfName = (character: string) => !" ,;:–-".includes(character);

/** With one space between its words, and no commas or dashes left at its ends. */
function trimmed(text: string): string {
  const characters = Array.from(text.replace(/\s+/g, " "));
  const first = characters.findIndex(isPartOfName);
  return first < 0 ? "" : characters.slice(first, characters.findLastIndex(isPartOfName) + 1).join("");
}

/** Takes what matches out of the text; the first group, or all of it. */
function takeOut(text: string, pattern: RegExp): [rest: string, found: string | null] {
  const match = pattern.exec(text);
  if (!match) return [text, null];
  return [trimmed(`${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`), match[1] ?? match[0]];
}

function withoutBullets(text: string): string {
  const rest = text.replace(BULLET, "");
  return rest === text || rest === "" ? rest : withoutBullets(rest);
}

/** "Ana și Dan Pop" are both Pop. */
function sharingLastName(first: string, second: string): string {
  const last = second.split(" ").at(-1);
  return first.includes(" ") || !second.includes(" ") || !last ? first : `${first} ${last}`;
}

function peopleIn(text: string): Pick<NameCell, "name" | "partner" | "notes" | "tooMany"> {
  const parts = text.split(BETWEEN_NAMES).map(trimmed).filter(Boolean);
  const [first = "", second = ""] = parts;
  if (parts.length > 2) return { name: trimmed(text), partner: null, notes: [], tooMany: true };
  if (SOMEBODY.test(foldText(second))) return { name: first, partner: null, notes: [`+ ${second}`], tooMany: false };
  return { name: sharingLastName(first, second), partner: second || null, notes: [], tooMany: false };
}

export function readNameCell(cell: string): NameCell {
  const [withoutAside, aside] = takeOut(trimmed(withoutBullets(cell)), ASIDE);
  const [withoutChildren, children] = takeOut(withoutAside, CHILDREN);
  const [withoutPhone, phone] = takeOut(withoutChildren, PHONE);
  const [names, unnamed] = takeOut(withoutPhone, UNNAMED);
  const people = peopleIn(names);
  const isDialled = phone !== null && isPhone(phone);
  const others = [aside, unnamed, isDialled ? null : phone].filter((note): note is string => !!note);
  return {
    ...people,
    phone: isDialled ? phone : null,
    children: Number(children ?? 0),
    notes: [...people.notes, ...others],
  };
}
