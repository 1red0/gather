import { isCouple, isSpecialGuest } from "@/features/guests/model/pairs";
import { looksTooShort } from "@/features/guests/model/phone-numbers";
import { tableTitle } from "@/features/seating/model/seating";
import { plainText } from "@/shared/client/format";
import { knownAmount } from "@/shared/client/money";
import { GIFT_FIELDS, hasGift } from "@/shared/domain/gifts";
import { t, tn } from "@/shared/i18n";

import { choices } from "../choices";
import type { Choice } from "../resource-config";
import { guestOf, type FormRules, type FormState, type GiftMoney, type Subject } from "./form-state";
import { guestFacts, type GuestFacts } from "./pairing";
import type { Values } from "./values";

export const CEREMONY_FIELDS = ["attends_church", "attends_city_hall"];

/** What a godparent who becomes an ordinary guest is asked again. */
const ASKED_AGAIN = ["rsvp_status", "table_id"];

const everyCeremony = Object.fromEntries(CEREMONY_FIELDS.map((name) => [name, true]));

/** What the couple, the godparents and pairs don't get to choose. */
export function guestRules(subject: Subject, form: FormState, money: GiftMoney): Partial<FormRules> {
  const facts = guestFacts(subject, form);
  const { couple, special, leavesParty, giftHolder } = facts;
  const weddingTable = subject.tables.find((table) => table.table_type === "wedding_party");
  return {
    hidden: hiddenFields(facts),
    always: leavesParty ? ASKED_AGAIN : [],
    fixed: {
      ...(special && { table_id: String(weddingTable?.id ?? ""), ...everyCeremony }),
      ...(couple && { guest_side: "none", plus_one: true }),
      ...(giftHolder && Object.fromEntries(GIFT_FIELDS.map((name) => [name, ""]))),
    },
    locked: lockedFields(facts),
    choices: guestChoices(subject, facts),
    hints: {
      gift_amount: [giftInEuros(form.values, facts, money), giftHint(facts)].filter(Boolean).join(" ") || undefined,
      guest_type: typeHint(form.values.guest_type, facts),
      phone: phoneHint(plainText(form.values.phone)),
      menu_type: menuHint(facts),
      ...(leavesParty && { rsvp_status: t("A godparent's answer is always yes. As an ordinary guest, what is it?") }),
    },
  };
}

/** The bride and groom don't give gifts. Answers are changed in the list, or on the guest's link. */
const hiddenFields = ({ couple, leavesParty }: GuestFacts): string[] => [
  ...(couple ? GIFT_FIELDS : []),
  ...(leavesParty ? [] : ["rsvp_status"]),
];

const lockedFields = ({ couple, special, giftHolder, guest }: GuestFacts): string[] => [
  ...(couple ? ["guest_side", "plus_one"] : []),
  ...(isCouple(guest?.guest_type) ? ["guest_type"] : []),
  ...(special ? ["table_id", ...CEREMONY_FIELDS] : []),
  ...(giftHolder ? GIFT_FIELDS : []),
];

function guestChoices({ config, tables }: Subject, { couple, guest }: GuestFacts): Record<string, readonly Choice[]> {
  const types = config.fields.find((field) => field.name === "guest_type")?.choices ?? [];
  return {
    table_id: tables.map((table) => [
      String(table.id),
      `${tableTitle(table)} · ${tn(table.available_seats, "{n} free seat", "{n} free seats")}`,
    ]),
    guest_side: choices("guest_side").filter(([side]) => (side === "none") === couple),
    // The bride and groom are only ever added together, so nobody on the list can become one of them alone.
    guest_type: guest && !isCouple(guest.guest_type) ? types.filter(([type]) => !isCouple(type)) : types,
  };
}

/** A new guest's menu is a guess; the couple and godparents have no link to change it on. */
const menuHint = ({ guest, special }: GuestFacts): string | undefined =>
  guest || special ? undefined : t("They can change it when they answer on their RSVP link.");

/** Too short to be a phone number at all is refused when it is saved; this one could be a slip. */
const phoneHint = (phone: string): string | undefined =>
  phone.replace(/\D/g, "").length >= 7 && looksTooShort(phone)
    ? t("This number looks incomplete: a mobile number has 10 digits.")
    : undefined;

/** What picking a type changes besides it. */
function typeHint(type: unknown, { addingCouple, joinsParty, guest, companion }: GuestFacts): string | undefined {
  if (addingCouple) return otherHalfHint(type);
  if (!joinsParty || !guest) return undefined;
  return companion
    ? bothBecomeGodparents()
    : t("Godparents always come: the answer becomes yes, at the wedding table.");
}

/** What happens to a pair when one of them is a godparent. */
export const bothBecomeGodparents = (): string =>
  t("Godparents always come: the answer of both becomes yes, at the wedding table.");

const otherHalfHint = (type: unknown): string =>
  type === "groom"
    ? t("The bride is added together with the groom: fill in her details below.")
    : t("The groom is added together with the bride: fill in his details below.");

/** Gifts are kept in RON: when the app shows euros, say so and what the amount comes to. */
function giftInEuros(values: Values, { giftHolder }: GuestFacts, { currency, format }: GiftMoney): string | undefined {
  const amount = giftHolder ? 0 : (knownAmount(plainText(values.gift_amount)) ?? 0);
  if (currency !== "EUR" || !(amount > 0)) return undefined;
  return t("Typed in RON, which is {amount} at today's rate.", { amount: format(amount) });
}

function giftHint({ giftHolder, partner, picked }: GuestFacts): string | undefined {
  if (giftHolder)
    return t(
      "A couple gives one gift: it is recorded on {name}, who brings them. Unlink them to record a separate gift.",
      { name: giftHolder.name },
    );
  if (partner) return t("The gift of the couple ({name} included).", { name: partner.name });
  if (picked && hasGift(picked))
    return t("{name}'s gift will be added to this one when you save.", { name: picked.name });
  return undefined;
}

/**
 * What another type fills in or clears. Only the couple has no side. The seat
 * and the answer of a godparent came with the type, so they go with it; what
 * was ticked or picked before is still there after a slip of the finger.
 */
export function followGuest(values: Values, before: Values, subject: Subject): Values {
  const side = values.guest_side === "none" ? "" : values.guest_side;
  const leaves =
    isSpecialGuest(guestOf(subject)?.guest_type) &&
    isSpecialGuest(before.guest_type) &&
    !isSpecialGuest(values.guest_type);
  return {
    ...values,
    guest_side: isCouple(values.guest_type) ? "none" : (side ?? ""),
    ...(leaves && { rsvp_status: "pending", table_id: "" }),
  };
}
