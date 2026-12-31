import { feeDrafts, type FeeDraft } from "@/features/expenses/model/fee-drafts";
import { paymentDrafts, type PaymentDraft } from "@/features/expenses/model/payment-drafts";
import { plannedDrafts, type PlannedDraft } from "@/features/expenses/model/planned-drafts";
import { rateDraft, type RateDraft } from "@/features/expenses/model/rate-drafts";
import { everyoneComes, findPartner, isCouple, pairingCandidates } from "@/features/guests/model/pairs";
import type { ApiRecord } from "@/shared/client/api";
import { childMenusFor, type ChildMenu } from "@/shared/domain/enums";
import type { Currency } from "@/shared/domain/currency";
import type { Guest, SeatingTable } from "@/shared/domain/records";

import type { Choice, FieldConfig, ResourceConfig } from "../resource-config";
import { initialValues, NOBODY, type PersonValues, type Values } from "./values";

/** What a form is about: the list, the record (null for a new one), and the rest of the list. */
export interface Subject {
  config: ResourceConfig;
  record: ApiRecord | null;
  /** The records currently listed, used for pairing and unique table types. */
  records: ApiRecord[];
  /** Every table, for a guest's seat; empty until loaded and for the other lists. */
  tables: SeatingTable[];
}

/** Everything filled in on the form. */
export interface FormState {
  values: Values;
  childMenus: ChildMenu[];
  fees: FeeDraft[];
  payments: PaymentDraft[];
  planned: PlannedDraft[];
  rate: RateDraft;
  restRate: RateDraft;
  /** The currency the amounts were typed in, while it isn't the one picked now. */
  typedIn: Currency | null;
  /** A new guest's plus-one, or the other half of a new couple. */
  plusOne: PersonValues;
  /** A guest without a plus-one gets someone from the list, or someone new. */
  partnerMode: "existing" | "new";
  partnerGuestId: string;
  /** Which answer the two keep, when the one picked from the list answered something else. */
  pairAnswer: string;
  newPartner: PersonValues;
  /** The other half of the couple, changed alongside. */
  coupleValues: PersonValues;
}

/** How the rest of the form changes its fields, by name. A field in none of these is as its list says. */
export interface FormRules {
  /** Fields that aren't asked now. */
  hidden: readonly string[];
  /** Fields whose value follows from the others, and what it is. */
  fixed: Values;
  /** Fields that can't be changed now. */
  locked: readonly string[];
  choices: Record<string, readonly Choice[]>;
  hints: Record<string, string | undefined>;
  /** Fields that are saved even when they are as they were: left out, the server would decide them. */
  always: readonly string[];
}

/** The currency amounts are shown in, and how to write one given in RON. */
export interface GiftMoney {
  currency: Currency;
  format: (ron: number) => string;
}

export const fieldsOf = ({ config, record }: Pick<Subject, "config" | "record">): FieldConfig[] =>
  config.fields.filter((field) => !field.createOnly || !record);

export const guestOf = ({ config, record }: Subject): Guest | null =>
  config.key === "guests" ? (record as Guest | null) : null;
export const guestsOf = ({ config, records }: Subject): Guest[] =>
  config.key === "guests" ? (records as Guest[]) : [];

/** The record's own fields and lists. */
function recordState(subject: Subject) {
  const stored: Partial<ApiRecord> = subject.record ?? {};
  return {
    values: initialValues(fieldsOf(subject), subject.record),
    childMenus: childMenusFor(Number(stored.children_count ?? 0), stored.children_menus as ChildMenu[] | undefined),
    fees: feeDrafts(stored.fees),
    payments: paymentDrafts(stored.payments),
    planned: plannedDrafts(stored.planned_payments),
    rate: rateDraft(stored.rate_on, "today"),
    restRate: rateDraft(stored.rest_rate_on, "same"),
    typedIn: null,
  };
}

/** A new guest comes to the ceremonies that everybody else comes to. */
const ceremoniesOfNew = (guests: Guest[]): Values => ({
  attends_church: everyoneComes(guests, "attends_church"),
  attends_city_hall: everyoneComes(guests, "attends_city_hall"),
});

export function initialState(subject: Subject): FormState {
  const guest = guestOf(subject);
  const guests = guestsOf(subject);
  const partner = guest ? findPartner(guest, guests) : undefined;
  const state = recordState(subject);
  const isNewGuest = subject.config.key === "guests" && !guest;
  return {
    ...state,
    values: isNewGuest ? { ...state.values, ...ceremoniesOfNew(guests) } : state.values,
    plusOne: NOBODY,
    partnerMode: guest && !partner && pairingCandidates(guest, guests).length > 0 ? "existing" : "new",
    partnerGuestId: "",
    pairAnswer: "",
    newPartner: NOBODY,
    coupleValues: partner ? { name: partner.name, menu_type: partner.menu_type, phone: partner.phone ?? "" } : NOBODY,
  };
}

/** What the next guest usually has in common with the one just added. */
const KEPT_FOR_NEXT = ["guest_type", "guest_side", "menu_type", "attends_church", "attends_city_hall"];

/** The form for the next guest. There is only one bride and one groom, so nothing is kept after them. */
export function nextState(subject: Subject, { values }: FormState): FormState {
  const start = initialState(subject);
  if (isCouple(values.guest_type)) return start;
  const kept = Object.fromEntries(KEPT_FOR_NEXT.map((name) => [name, values[name]]));
  return { ...start, values: { ...start.values, ...kept } };
}
