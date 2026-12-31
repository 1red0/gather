import { feePayload } from "@/features/expenses/model/fee-drafts";
import { paymentPayload } from "@/features/expenses/model/payment-drafts";
import { plannedPayload } from "@/features/expenses/model/planned-drafts";
import { ratePayload } from "@/features/expenses/model/rate-drafts";
import { childrenOf } from "@/features/seating/model/seating";

import { GIFT_FIELDS } from "@/shared/domain/gifts";

import { valueOf } from "./form-rules";
import { fieldsOf, type FormRules, type FormState, type Subject } from "./form-state";
import { guestFacts, newPairing } from "./pairing";
import { personPayload, toPayloadValue } from "./values";

type Payload = Record<string, unknown>;

/** Fields with an editor and state of their own. */
const OWN_EDITOR_FIELDS = ["fees", "payments", "planned_payments", "rate_on", "rest_rate_on", "children_count"];

const isGift = (name: string) => GIFT_FIELDS.some((field) => field === name);

/** What to save for the record itself. */
export function payloadOf(subject: Subject, form: FormState, rules: FormRules): Payload {
  const fields = fieldsOf(subject).filter((field) => !rules.hidden.includes(field.name));
  const has = (name: string) => fields.some((field) => field.name === name);
  const { bringsPlusOne, giftHolder } = guestFacts(subject, form);
  return {
    ...Object.fromEntries(
      fields
        // The plus-one's gift is the pair's, kept on their guest.
        .filter(({ name }) => !OWN_EDITOR_FIELDS.includes(name) && !(giftHolder && isGift(name)))
        .map((field) => [field.name, toPayloadValue(field, valueOf(rules, form.values, field.name))]),
    ),
    ...(has("fees") && { fees: feePayload(form.fees) }),
    ...(has("payments") && {
      payments: paymentPayload(form.payments),
      planned_payments: plannedPayload(form.planned),
      rate_on: ratePayload(form.rate, "today"),
      rest_rate_on: ratePayload(form.restRate, "same"),
    }),
    ...(has("children_count") && { children_menus: form.childMenus }),
    ...(bringsPlusOne && { partner: personPayload(form.plusOne) }),
  };
}

/**
 * What was changed since the form opened. Only that is saved: the rest may have
 * been changed meanwhile, by the guest on their link or by someone else.
 */
export function changesOf(subject: Subject, form: FormState, opened: FormState, rules: FormRules): Payload {
  // As it was stored, so a value the form decides itself is saved when it differs.
  const before = payloadOf(subject, opened, { ...rules, hidden: [], fixed: {} });
  const now = payloadOf(subject, form, rules);
  const decided = Object.fromEntries(rules.always.map((name) => [name, now[name]]));
  return { ...onlyChanged(now, before), ...decided };
}

/** The values that aren't the same as before. */
export const onlyChanged = (now: Payload, before: Payload): Payload =>
  Object.fromEntries(
    Object.entries(now).filter(([name, value]) => JSON.stringify(value) !== JSON.stringify(before[name])),
  );

/**
 * What has to be saved before two guests are paired, if anything. Pairing adds
 * the plus-one's gift to this guest's: a changed amount goes first. Fewer
 * children may be what lets the two be paired, and another table what has room for both.
 */
export function beforePairing(subject: Subject, form: FormState, payload: Payload): Payload | null {
  const { guest } = guestFacts(subject, form);
  if (!guest || !isPairingNow(subject, form)) return null;
  const gifts = GIFT_FIELDS.map((field) => [field, payload[field] ?? null] as const);
  const isMoving = payload.table_id !== guest.table_id && payload.guest_type === guest.guest_type;
  const first = {
    ...Object.fromEntries(gifts.filter(([field, amount]) => amount !== (guest[field] ?? null))),
    ...(isMoving && { table_id: payload.table_id }),
    ...(form.childMenus.length < childrenOf(guest) && { children_menus: form.childMenus }),
  };
  return Object.keys(first).length > 0 ? first : null;
}

/** Saving gives a guest without a plus-one somebody to come with. */
export function isPairingNow(subject: Subject, form: FormState): boolean {
  const { guest, partner } = guestFacts(subject, form);
  return !!guest && !partner && newPairing(form) !== null;
}
