import { childMenusFor, type ChildMenu, type MenuType } from "@/shared/domain/enums";

import {
  alwaysComes,
  ceremoniesOf,
  isComing,
  isForSeveral,
  type Answer,
  type Ceremony,
  type RsvpLink,
} from "./rsvp-link";

/** What is filled in on the form. "" is not answered yet. */
export interface RsvpAnswers {
  party: Answer | "";
  ceremonies: Partial<Record<Ceremony, Answer | null>>;
  /** The invited guests who come (each answers for themselves); the others said no. */
  coming: number[];
  menus: Record<number, MenuType>;
  bringsChildren: Answer | "";
  childMenus: ChildMenu[];
  bringsPlusOne: Answer | "";
  plusOneName: string;
  plusOneMenu: MenuType;
  message: string;
}

/** What the server is told (POST /api/rsvp/[token]). */
export interface RsvpBody {
  status: Answer;
  coming: number[];
  menus: Partial<Record<number, MenuType>>;
  ceremonies: Partial<Record<Ceremony, Answer | null>>;
  message: string | null;
  children_menus: ChildMenu[];
  /** `responded_at` of the link this was filled in on: the server refuses it when someone answered since. */
  seen_responded_at?: number | null;
  /** Only where the invitation allows one. */
  plus_one?: { name: string; menu_type: MenuType } | null;
}

/** "yes" for something, "no" once they answered without it, "" while nobody said. */
const known = (given: boolean, answered: boolean): Answer | "" => {
  if (given) return "yes";
  return answered ? "no" : "";
};

/** Where they come and who: everyone on a new invitation (they untick whoever can't), else what they answered. */
function startingPlaces({ answered, guests, ceremony_answers: ceremonies }: RsvpLink) {
  const everyone = guests.map((guest) => guest.id);
  if (!answered) return { party: "" as const, ceremonies: {}, coming: everyone };
  const coming = guests.filter(isComing).map((guest) => guest.id);
  return {
    // The party answer is "yes" when anyone on the invitation comes.
    party: known(
      guests.some((guest) => guest.rsvp_status === "yes"),
      true,
    ),
    ceremonies: ceremonies ?? {},
    coming: coming.length > 0 ? coming : everyone,
  };
}

function startingPlusOne({ answered, plus_one: plusOne, plus_one_allowed: allowed }: RsvpLink) {
  if (plusOne) return { bringsPlusOne: "yes" as const, plusOneName: plusOne.name, plusOneMenu: plusOne.menu_type };
  return { bringsPlusOne: known(false, answered && !!allowed), plusOneName: "", plusOneMenu: "standard" as const };
}

/** The form as it opens: empty but for what the couple entered, or with the last answer. */
export function startingAnswers(link: RsvpLink): RsvpAnswers {
  const children = link.children_count ?? 0;
  return {
    ...startingPlaces(link),
    ...startingPlusOne(link),
    menus: Object.fromEntries(link.guests.map((guest) => [guest.id, guest.menu_type])),
    bringsChildren: known(children > 0, link.answered),
    childMenus: childMenusFor(children, link.children_menus),
    message: link.message ?? "",
  };
}

/** At least a first and a last name. */
export const isFullName = (name: string): boolean => /^\S+(\s+\S+)+$/.test(name.trim());

/**
 * The invited guests who come: everyone when someone always attends, the one
 * guest of a single invitation when they come anywhere, otherwise those ticked.
 */
function comingIds(link: RsvpLink, anywhere: boolean, ticked: number[]): number[] {
  const ids = link.guests.map((guest) => guest.id);
  if (alwaysComes(link)) return ids;
  if (!anywhere) return [];
  return isForSeveral(link) ? ids.filter((id) => ticked.includes(id)) : ids;
}

/** What follows from the answers so far: who comes, and what is left to ask them. */
export function whatFollows(link: RsvpLink, answers: RsvpAnswers) {
  const always = alwaysComes(link);
  const toParty = always || answers.party === "yes";
  // Coming to at least one place: then they may bring a plus-one and children, who come along everywhere they said yes.
  const anywhere = toParty || ceremoniesOf(link).some((kind) => answers.ceremonies[kind] === "yes");
  const who = comingIds(link, anywhere, answers.coming);
  return {
    always,
    toParty,
    who,
    /** Two people on the invitation: each answers for themselves. */
    askWho: isForSeveral(link) && !always && anywhere,
    /** Whoever comes alone may bring someone else. */
    offerPlusOne: !!link.plus_one_allowed && who.length === 1,
  };
}

/** Whether a "do you bring…?" is answered, and with a "yes" also filled in. */
const isSettled = (brings: Answer | "", filledIn: boolean): boolean =>
  brings === "no" || (brings === "yes" && filledIn);

/** Everything that has to be answered is. */
export function isComplete(link: RsvpLink, answers: RsvpAnswers): boolean {
  const { always, askWho, offerPlusOne, who } = whatFollows(link, answers);
  const allPlaces = !!answers.party && ceremoniesOf(link).every((kind) => answers.ceremonies[kind]);
  if (!always && !allPlaces) return false;
  if (who.length === 0) return !askWho;
  if (offerPlusOne && !isSettled(answers.bringsPlusOne, isFullName(answers.plusOneName))) return false;
  return isSettled(answers.bringsChildren, answers.childMenus.length > 0);
}

/** What to send, or null while the party isn't answered. */
export function bodyOf(link: RsvpLink, answers: RsvpAnswers): RsvpBody | null {
  const { always, who, offerPlusOne } = whatFollows(link, answers);
  const party = always ? "yes" : answers.party;
  if (!party) return null;
  // Nobody comes: a plain no, everywhere.
  const nobody = who.length === 0;
  const answerTo = (kind: Ceremony) => (always ? "yes" : answers.ceremonies[kind]);
  const plusOne =
    offerPlusOne && answers.bringsPlusOne === "yes"
      ? { name: answers.plusOneName.trim().replace(/\s+/g, " "), menu_type: answers.plusOneMenu }
      : null;
  return {
    status: nobody ? "no" : party,
    coming: who,
    menus: Object.fromEntries(Object.entries(answers.menus).filter(([id]) => who.includes(Number(id)))),
    ceremonies: Object.fromEntries(ceremoniesOf(link).map((kind) => [kind, nobody ? "no" : answerTo(kind)])),
    message: answers.message.trim() || null,
    children_menus: !nobody && answers.bringsChildren === "yes" ? answers.childMenus : [],
    ...(link.plus_one_allowed && { plus_one: plusOne }),
  };
}

/** The link after an answer in a preview, which is only shown and never sent. */
export const asIfSent = (link: RsvpLink, body: RsvpBody): RsvpLink => ({
  ...link,
  answered: true,
  guests: link.guests.map((guest) => ({
    ...guest,
    rsvp_status: body.coming.includes(guest.id) ? body.status : "no",
    menu_type: body.menus[guest.id] ?? guest.menu_type,
  })),
  children_menus: body.children_menus,
  children_count: body.children_menus.length,
  plus_one: body.plus_one ? { id: 0, ...body.plus_one } : null,
  message: body.message,
});
