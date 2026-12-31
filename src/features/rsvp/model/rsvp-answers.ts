import type { InvitationPlace } from "@/shared/client/event-details";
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
  /** Whether they come at all: a no says everything, a yes asks about each place when there are several. */
  comes: Answer | "";
  /** The party, on an invitation with ceremonies; without them it is `comes`. */
  party: Answer | "";
  ceremonies: Partial<Record<Ceremony, Answer | null>>;
  /** The invited guests who come (each answers for themselves); the others said no. */
  coming: number[];
  menus: Record<number, MenuType>;
  /** Allergies or a diet, by guest; "" for none. */
  diets: Record<number, string>;
  bringsChildren: Answer | "";
  childMenus: ChildMenu[];
  bringsPlusOne: Answer | "";
  plusOneName: string;
  plusOneMenu: MenuType;
  plusOneDiet: string;
  message: string;
}

/** What the server is told (POST /api/rsvp/[token]). */
export interface RsvpBody {
  status: Answer;
  coming: number[];
  menus: Partial<Record<number, MenuType>>;
  /** Only of those who come to the party. */
  diets: Partial<Record<number, string>>;
  ceremonies: Partial<Record<Ceremony, Answer | null>>;
  message: string | null;
  children_menus: ChildMenu[];
  /** `responded_at` of the link this was filled in on: the server refuses it when someone answered since. */
  seen_responded_at?: number | null;
  /** Only where the invitation allows one. */
  plus_one?: { name: string; menu_type: MenuType; diet?: string } | null;
}

/** "yes" for something, "no" once they answered without it, "" while nobody said. */
const known = (given: boolean, answered: boolean): Answer | "" => {
  if (given) return "yes";
  return answered ? "no" : "";
};

/** Where they come and who: everyone on a new invitation (they untick whoever can't), else what they answered. */
function startingPlaces({ answered, guests, ceremony_answers: ceremonies }: RsvpLink) {
  const everyone = guests.map((guest) => guest.id);
  const unknown = { party: "" as const, ceremonies: {}, coming: everyone };
  if (!answered) return { ...unknown, comes: "" as const };
  const coming = guests.filter(isComing).map((guest) => guest.id);
  // Whoever comes after all is asked about each place, instead of finding a no at all of them.
  if (coming.length === 0) return { ...unknown, comes: "no" as const };
  return {
    comes: "yes" as const,
    // The party answer is "yes" when anyone on the invitation comes.
    party: known(
      guests.some((guest) => guest.rsvp_status === "yes"),
      true,
    ),
    ceremonies: ceremonies ?? {},
    coming,
  };
}

function startingPlusOne({ answered, plus_one: plusOne, plus_one_allowed: allowed }: RsvpLink) {
  if (!plusOne)
    return {
      bringsPlusOne: known(false, answered && !!allowed),
      plusOneName: "",
      plusOneMenu: "standard" as const,
      plusOneDiet: "",
    };
  const { name, menu_type, diet } = plusOne;
  return { bringsPlusOne: "yes" as const, plusOneName: name, plusOneMenu: menu_type, plusOneDiet: diet ?? "" };
}

/** The form as it opens: empty but for what the couple entered, or with the last answer. */
export function startingAnswers(link: RsvpLink): RsvpAnswers {
  const children = link.children_count ?? 0;
  return {
    ...startingPlaces(link),
    ...startingPlusOne(link),
    menus: Object.fromEntries(link.guests.map((guest) => [guest.id, guest.menu_type])),
    diets: Object.fromEntries(link.guests.map((guest) => [guest.id, guest.diet ?? ""])),
    bringsChildren: known(children > 0, link.answered),
    childMenus: childMenusFor(children, link.children_menus),
    message: link.message ?? "",
  };
}

/** What they said about each place: "no" everywhere when they don't come at all, "yes" when they always do. */
function atPlaces(
  link: RsvpLink,
  { comes, party, ceremonies }: RsvpAnswers,
): Pick<RsvpAnswers, "party" | "ceremonies"> {
  const kinds = ceremoniesOf(link);
  const always = alwaysComes(link);
  if (!always && comes === "yes" && kinds.length > 0) return { party, ceremonies };
  const everywhere = always ? "yes" : comes;
  return { party: everywhere, ceremonies: Object.fromEntries(kinds.map((kind) => [kind, everywhere || null])) };
}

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
  const { party, ceremonies } = atPlaces(link, answers);
  const toParty = party === "yes";
  // Coming to at least one place: then they may bring a plus-one and children, who come along everywhere they said yes.
  const toCeremony = ceremoniesOf(link).some((kind) => ceremonies[kind] === "yes");
  const anywhere = toParty || toCeremony;
  const who = comingIds(link, anywhere, answers.coming);
  return {
    always,
    /** Several places: whoever comes says to which. */
    askWhere: !always && answers.comes === "yes" && ceremoniesOf(link).length > 0,
    toParty,
    who,
    /** Two people on the invitation: each answers for themselves. */
    askWho: isForSeveral(link) && !always && anywhere,
    /** Whoever comes alone may bring someone else. */
    offerPlusOne: !!link.plus_one_allowed && who.length === 1,
    toSeveralPlaces: toParty && toCeremony,
  };
}

/** Several people come to several places: the form doesn't ask who goes where. */
export function mayPart(link: RsvpLink, answers: RsvpAnswers): boolean {
  const { who, offerPlusOne, toSeveralPlaces } = whatFollows(link, answers);
  const withPlusOne = offerPlusOne && answers.bringsPlusOne === "yes";
  return toSeveralPlaces && (who.length > 1 || withPlusOne || answers.bringsChildren === "yes");
}

/** A question of the form that has to be answered, by the name of its fields. */
export type Question =
  "comes" | `answer-${InvitationPlace["kind"]}` | "coming" | "plus_one" | "plus_one_name" | "children";

const missingPlace = (link: RsvpLink, { party, ceremonies }: RsvpAnswers): Question | null => {
  const kind = ceremoniesOf(link).find((one) => !ceremonies[one]);
  if (kind) return `answer-${kind}`;
  return party ? null : "answer-restaurant";
};

const missingPlusOne = ({ bringsPlusOne, plusOneName }: RsvpAnswers): Question | null => {
  if (!bringsPlusOne) return "plus_one";
  return bringsPlusOne === "yes" && !plusOneName.trim() ? "plus_one_name" : null;
};

/** The first question still to answer, from the top of the form; null when the answer can be sent. */
export function firstMissing(link: RsvpLink, answers: RsvpAnswers): Question | null {
  const { always, askWhere, askWho, offerPlusOne, who } = whatFollows(link, answers);
  if (!always && !answers.comes) return "comes";
  const where = askWhere ? missingPlace(link, answers) : null;
  if (where) return where;
  if (who.length === 0) return askWho ? "coming" : null;
  return (offerPlusOne ? missingPlusOne(answers) : null) ?? (answers.bringsChildren ? null : "children");
}

/** What the restaurant is told about whoever comes there. */
const foodOf = ({ menus, diets }: RsvpAnswers, who: number[], toParty: boolean): Pick<RsvpBody, "menus" | "diets"> => {
  const ofThose = <Value>(all: Record<number, Value>) =>
    Object.fromEntries(Object.entries(all).filter(([id]) => who.includes(Number(id))));
  return { menus: ofThose(menus), diets: toParty ? ofThose(diets) : {} };
};

function plusOneIn(answers: RsvpAnswers, toParty: boolean): NonNullable<RsvpBody["plus_one"]> | null {
  if (answers.bringsPlusOne !== "yes") return null;
  return {
    name: answers.plusOneName.trim().replace(/\s+/g, " "),
    menu_type: answers.plusOneMenu,
    ...(toParty && { diet: answers.plusOneDiet }),
  };
}

/** What to send, or null while something is missing. */
export function bodyOf(link: RsvpLink, answers: RsvpAnswers): RsvpBody | null {
  if (firstMissing(link, answers)) return null;
  const { who, offerPlusOne, toParty } = whatFollows(link, answers);
  const { party, ceremonies } = atPlaces(link, answers);
  // Nobody comes: a plain no, everywhere.
  const nobody = who.length === 0;
  const plusOne = offerPlusOne ? plusOneIn(answers, toParty) : null;
  return {
    status: nobody ? "no" : party || "no",
    coming: who,
    ...foodOf(answers, who, toParty),
    ceremonies: Object.fromEntries(ceremoniesOf(link).map((kind) => [kind, nobody ? "no" : ceremonies[kind]])),
    message: answers.message.trim() || null,
    children_menus: !nobody && answers.bringsChildren === "yes" ? answers.childMenus : [],
    ...(link.plus_one_allowed && { plus_one: plusOne }),
  };
}

/** The link after an answer in a preview, which is only shown and never sent. */
export const asIfSent = (link: RsvpLink, body: RsvpBody): RsvpLink => ({
  ...link,
  answered: true,
  answered_by_couple: false,
  guests: link.guests.map((guest) => ({
    ...guest,
    rsvp_status: body.coming.includes(guest.id) ? body.status : "no",
    menu_type: body.menus[guest.id] ?? guest.menu_type,
    diet: body.diets[guest.id]?.trim() ?? guest.diet ?? null,
  })),
  children_menus: body.children_menus,
  children_count: body.children_menus.length,
  plus_one: body.plus_one ? { id: 0, ...body.plus_one } : null,
  message: body.message,
});
