import { isCouple, isSpecialGuest } from "@/features/guests/model/pairs";
import { tableTitle } from "@/features/seating/model/seating";
import { plainText } from "@/shared/client/format";
import { knownAmount } from "@/shared/client/money";
import { t } from "@/shared/i18n";

import { choices } from "../choices";
import type { Choice } from "../resource-config";
import type { FormRules, FormState, GiftMoney, Subject } from "./form-state";
import { guestFacts, type GuestFacts } from "./pairing";
import type { Values } from "./values";

export const CEREMONY_FIELDS = ["attends_church", "attends_city_hall"];

const everyCeremony = Object.fromEntries(CEREMONY_FIELDS.map((name) => [name, true]));

/** What the couple, the godparents and pairs don't get to choose. */
export function guestRules(subject: Subject, form: FormState, money: GiftMoney): Partial<FormRules> {
  const facts = guestFacts(subject, form);
  const { couple, special, giftHolder } = facts;
  const weddingTable = subject.tables.find((table) => table.table_type === "wedding_party");
  return {
    // The bride and groom don't give gifts.
    hidden: couple ? ["gift_amount"] : [],
    fixed: {
      ...(special && { table_id: String(weddingTable?.id ?? ""), ...everyCeremony }),
      ...(couple && { guest_side: "none", plus_one: true }),
      ...(giftHolder && { gift_amount: "" }),
    },
    locked: lockedFields(facts),
    choices: guestChoices(subject, facts),
    hints: {
      gift_amount: [giftInEuros(form.values, facts, money), giftHint(facts)].filter(Boolean).join(" ") || undefined,
      ...(facts.addingCouple && { guest_type: otherHalfHint(form.values.guest_type) }),
    },
  };
}

const lockedFields = ({ couple, special, giftHolder, guest }: GuestFacts): string[] => [
  ...(couple ? ["guest_side", "plus_one"] : []),
  ...(isCouple(guest?.guest_type) ? ["guest_type"] : []),
  ...(special ? ["table_id", ...CEREMONY_FIELDS] : []),
  ...(giftHolder ? ["gift_amount"] : []),
];

function guestChoices({ config, tables }: Subject, { couple, guest }: GuestFacts): Record<string, readonly Choice[]> {
  const types = config.fields.find((field) => field.name === "guest_type")?.choices ?? [];
  return {
    table_id: tables.map((table) => [
      String(table.id),
      `${tableTitle(table)} · ${t("{n} available", { n: table.available_seats })}`,
    ]),
    guest_side: choices("guest_side").filter(([side]) => (side === "none") === couple),
    // The bride and groom are only ever added together, so nobody on the list can become one of them alone.
    guest_type: guest && !isCouple(guest.guest_type) ? types.filter(([type]) => !isCouple(type)) : types,
  };
}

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
  if (picked?.gift_amount != null)
    return t("{name}'s gift will be added to this one when you save.", { name: picked.name });
  return undefined;
}

/** Only the couple has no side, and the couple and godparents always come to both ceremonies. */
export function followGuest(values: Values): Values {
  const side = values.guest_side === "none" ? "" : values.guest_side;
  return {
    ...values,
    guest_side: isCouple(values.guest_type) ? "none" : (side ?? ""),
    ...(isSpecialGuest(values.guest_type) && everyCeremony),
  };
}
