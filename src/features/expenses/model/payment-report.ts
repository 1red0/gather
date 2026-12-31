import type { ResourceKey } from "@/features/records/model/resource-config";
import { formatDate } from "@/shared/client/format";
import { formatRate } from "@/shared/client/money";
import type { Currency } from "@/shared/domain/currency";
import type { PaidInRon, PaidRecord, PlannerData, VenueChoice } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import { buildExpenseReport, type ExpenseReport } from "./expense-report";
import { duesOf, type Due } from "./dues";
import { currencyOf, ownRate, restRate, ROUNDING_RON } from "./item-money";
import { isBooked, itemCost, pricedItems, type ExpenseCategory, type PricedItem } from "./priced-items";
import { paidAbove } from "./overpaid";
import { paidOptions, paidShown } from "./venues";

export interface PaymentLine {
  resource: ResourceKey;
  id: number;
  category: ExpenseCategory;
  /** For other expenses: their own category ("Rings"). */
  subcategory?: string | undefined;
  item: string;
  /** Estimated cost, or null when not priced. */
  cost: number | null;
  /** What was handed over, each payment at the rate of its day. */
  paid: number;
  /** The part of the cost not covered yet, at the rate chosen for the rest, never negative; null when not priced. */
  remaining: number | null;
  /** What was paid above the cost; 0 when nothing was, or there is no cost yet. */
  above: number;
  /** What is left in the item's own currency, when the days' rates make cost minus paid differ from it. */
  own_left: { amount: number; currency: Currency } | null;
  /** What is still to pay, soonest first: the planned instalments and the rest. */
  dues: Due[];
  /** The first day something is due. */
  due_date: string | null;
  /** How many guests the cost is for, while more may still say yes; null when it doesn't depend on them. */
  confirmed_so_far: number | null;
  /** Its exchange rates in words, when any was chosen: one line each. */
  rates: string[];
  /**
   * "paid" only when the whole known cost is paid; "partial" when some money
   * was paid but the cost is not (or not yet known to be) covered.
   */
  status: PaymentStatus;
}

/** Where a payment is on the Budget page: a reminder links to it. */
export const lineAnchor = ({ resource, id }: Pick<PaymentLine, "resource" | "id">) => `pay-${resource}-${id}`;

export type PaymentStatus = "paid" | "partial" | "unpaid";

export interface PaymentReport {
  lines: PaymentLine[];
  totalPaid: number;
  totalRemaining: number;
}

/** The rate chosen for what is left to pay, in words; none while it follows the item's own. */
function restRateText(record: PaidRecord, own: number | null): string[] {
  if (!record.rest_rate_on) return [];
  if (record.rest_rate_on === "today") return own === null ? [] : [t("Left to pay: today's rate")];
  const rest = restRate(record);
  if (rest === null) return [];
  const date = formatDate(record.rest_rate_on);
  return [t("Left to pay: 1 EUR = {rate} RON, from {date}", { rate: formatRate(rest), date })];
}

/** The exchange rates chosen for an item, in words; none while it follows today's. */
function chosenRates(record: PaidRecord): string[] {
  const own = ownRate(record);
  const date = formatDate(record.rate_on);
  return [
    ...(own === null ? [] : [t("1 EUR = {rate} RON, from {date}", { rate: formatRate(own), date })]),
    ...restRateText(record, own),
  ];
}

interface Payable extends Pick<PaymentLine, "resource" | "category" | "subcategory" | "item" | "cost"> {
  record: PaidRecord & PaidInRon;
  /** The guests it is priced for while the cost can still grow, so that it can't be called paid. */
  soFar?: number | null;
}

/** What is not covered yet, in the prices' currency. */
function notCovered(cost: number, record: PaidInRon) {
  const left = cost - (record.amount_paid ?? 0);
  return left < ROUNDING_RON ? 0 : left;
}

/** Payments keep the rate of their day, so what is left isn't always the cost minus what was paid. */
function ownLeft(
  cost: number | null,
  record: PaidRecord & PaidInRon,
  remaining: number | null,
): PaymentLine["own_left"] {
  if (cost === null || !remaining || record.own_scale === undefined) return null;
  if (Math.abs(cost - paidShown(record) - remaining) < ROUNDING_RON) return null;
  return { amount: (cost - (record.amount_paid ?? 0)) * record.own_scale, currency: currencyOf(record) };
}

function statusOf(cost: number | null, remaining: number | null, record: PaidInRon, open: boolean): PaymentStatus {
  if (cost != null && cost > 0 && remaining === 0 && !open) return "paid";
  return (record.amount_paid ?? 0) > 0 ? "partial" : "unpaid";
}

function paymentLine({ record, soFar = null, ...shown }: Payable): PaymentLine {
  const { cost } = shown;
  const left = cost == null ? null : notCovered(cost, record);
  const remaining = left === null ? null : left * (record.rest_scale ?? 1);
  const dues = duesOf(record, left, soFar !== null);
  return {
    ...shown,
    id: record.id,
    paid: paidShown(record),
    remaining,
    above: cost ? paidAbove(cost, record) : 0,
    own_left: ownLeft(cost, record, remaining),
    dues,
    due_date: dues[0]?.date ?? null,
    confirmed_so_far: cost == null ? null : soFar,
    rates: chosenRates(record),
    status: statusOf(cost, remaining, record, soFar !== null),
  };
}

/** What was paid is all it costs: nothing more is owed for something that isn't picked or booked. */
const settledLine = (
  shown: Pick<PaymentLine, "resource" | "category" | "subcategory" | "item">,
  record: PaidRecord & PaidInRon,
): PaymentLine => ({
  ...shown,
  id: record.id,
  cost: paidShown(record),
  paid: paidShown(record),
  remaining: 0,
  above: 0,
  own_left: null,
  dues: [],
  due_date: null,
  confirmed_so_far: null,
  rates: [],
  status: "paid",
});

const paidOptionLine = (venue: VenueChoice): PaymentLine =>
  settledLine({ resource: "venues", category: "Venue", subcategory: t("Not picked"), item: venue.name }, venue);

/** What is owed for an item; an offer has a line only once something was paid for it. */
function itemLines(priced: PricedItem): PaymentLine[] {
  const { resource, category, subcategory, item, record } = priced;
  const shown = { resource, category, subcategory, item };
  if (isBooked(record)) return [paymentLine({ ...shown, cost: itemCost(priced), record })];
  return paidShown(record) > 0 ? [settledLine({ ...shown, subcategory: t("Not booked") }, record)] : [];
}

/** Open payments by due date first, then those without a date, then the paid ones. */
function sortKey({ status, due_date }: PaymentLine) {
  if (status === "paid") return "2";
  return due_date ? `0${due_date}` : "1";
}

/**
 * What each vendor costs, what has been paid and what is still owed. A
 * venue's cost is its estimate (menus and drinks, or its fee).
 */
export function buildPaymentReport(data: PlannerData, report: ExpenseReport): PaymentReport {
  // The restaurant's estimate counts only guests who replied yes, so while
  // others have not answered it can sit below what was already paid.
  const awaitingReplies = data.guests.some((guest) => guest.rsvp_status === "pending");
  const lines = [
    ...report.venues.map(({ venue, type, cost }) =>
      paymentLine({
        resource: "venues",
        category: "Venue",
        item: venue.name,
        cost,
        record: venue,
        soFar: type === "restaurant" && awaitingReplies ? report.guestCount : null,
      }),
    ),
    ...paidOptions(data).map(paidOptionLine),
    ...pricedItems(data).flatMap(itemLines),
  ].sort((left, right) => sortKey(left).localeCompare(sortKey(right)));
  return {
    lines,
    totalPaid: lines.reduce((sum, line) => sum + line.paid, 0),
    totalRemaining: lines.reduce((sum, line) => sum + (line.remaining ?? 0), 0),
  };
}

/** The day something is due first, with what and how much; null when nothing has a date. */
export function nextPayment({ lines }: Pick<PaymentReport, "lines">) {
  const [first] = lines
    .flatMap(({ item, dues }) => dues.flatMap(({ date, amount }) => (date ? [{ item, date, amount }] : [])))
    .sort((left, right) => left.date.localeCompare(right.date));
  return first ?? null;
}

/** What a restaurant's cost depends on besides its own prices: who comes, and the vendor teams it feeds. */
export type VenueParty = Pick<PlannerData, "guests" | "entertainments" | "photo-videos">;

/** The planner's data with only one page's records (and who the restaurant feeds) in it. */
export const pageData = <Key extends ResourceKey>(
  resource: Key,
  records: PlannerData[Key],
  party?: VenueParty,
): PlannerData => ({
  guests: [],
  tables: [],
  venues: [],
  attires: [],
  decorations: [],
  entertainments: [],
  "photo-videos": [],
  "other-expenses": [],
  tasks: [],
  ...party,
  [resource]: records,
});

/** The payments of one page's records (in RON, see recordInRon), by record id, worked out as on the budget page. */
export function paymentLinesFor<Key extends ResourceKey>(
  resource: Key,
  records: PlannerData[Key],
  party?: VenueParty,
): Map<number, PaymentLine> {
  const data = pageData(resource, records, party);
  const { lines } = buildPaymentReport(data, buildExpenseReport(data, String));
  return new Map(lines.filter((line) => line.resource === resource).map((line) => [line.id, line]));
}
