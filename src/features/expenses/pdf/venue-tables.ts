/** The venues that count in the total, and what each would cost where there are several of a type. */
import { choiceLabel } from "@/features/records/model/choices";
import type { VenueComparison } from "../model/venue-choice";
import { t, tn } from "@/shared/i18n";
import { clean } from "@/shared/pdf/words";
import { itemAt } from "@/shared/item-at";

import { inBoth, mainAmount, money, moneyOr, type ExpensesPdfInput, type Figures } from "./figures";
import type { MoneyTable, TableRow } from "./money-table";

type CountedVenue = Figures["report"]["venues"][number];
type VenueOption = VenueComparison["options"][number];

/** What a venue's cost is made of. */
function pricedBy({ venue, type }: CountedVenue, guestCount: number): string {
  if (type === "restaurant") return tn(guestCount, "Menus and drinks, {n} guest", "Menus and drinks, {n} guests");
  return venue.fees.length ? tn(venue.fees.length, "{n} fee", "{n} fees") : t("No fees");
}

function countedRows(input: ExpensesPdfInput): TableRow[] {
  const { venues, guestCount } = input.report;
  if (!venues.length) return [];
  const rows = venues.map((counted, index) => ({
    cells: [
      clean(counted.venue.name),
      choiceLabel("venue_type", counted.type),
      pricedBy(counted, guestCount),
      moneyOr(counted.cost, itemAt(input.inOther.report.venues, index).cost, t("Not priced")),
    ],
    muted: counted.cost == null,
  }));
  const total = inBoth(input, ({ report }) => report.venues.reduce((sum, { cost }) => sum + (cost ?? 0), 0));
  return [...rows, { cells: [t("Total"), "", "", total], bold: true }];
}

export const venuesTable = (input: ExpensesPdfInput): MoneyTable => ({
  eyebrow: t("ONE VENUE OF EACH TYPE"),
  title: t("Venues"),
  columns: [
    { header: t("Venue"), width: 0.36 },
    { header: t("Venue type"), width: 0.2 },
    { header: t("Priced by"), width: 0.26 },
    { header: t("Estimate"), width: 0.18, align: "right" },
  ],
  rows: countedRows(input),
  empty: t("No venues yet."),
});

/** Its name, with what to know about its figures in brackets. */
function optionName({ venue, counted, cost, paidElsewhere }: VenueOption, input: ExpensesPdfInput): string {
  const amount = mainAmount(money(paidElsewhere, 0), input);
  const notes = [
    counted && t("In the total"),
    paidElsewhere > 0 && cost !== null && t("the total includes {amount} already paid to another venue", { amount }),
  ].filter(Boolean);
  return notes.length ? `${clean(venue.name)} (${notes.join("; ")})` : clean(venue.name);
}

/** Every venue of the types that have several, with the wedding's total if it were the one. */
export const comparisonTable = (input: ExpensesPdfInput): MoneyTable => ({
  eyebrow: t("BEFORE YOU DECIDE"),
  title: t("Compare venues"),
  columns: [
    { header: t("Venue"), width: 0.34 },
    { header: t("Venue type"), width: 0.2 },
    { header: t("Its cost"), width: 0.22, align: "right" },
    { header: t("Wedding total with it"), width: 0.24, align: "right" },
  ],
  rows: input.venues.flatMap(({ type, options }, group) =>
    options.map((option, index) => {
      const other = itemAt(itemAt(input.inOther.venues, group).options, index);
      const unpriced = option.cost == null;
      return {
        cells: [
          optionName(option, input),
          choiceLabel("venue_type", type),
          moneyOr(option.cost, other.cost, t("Not priced")),
          unpriced ? t("Not known yet") : money(option.total, other.total),
        ],
        bold: option.counted,
        muted: unpriced,
      };
    }),
  ),
});
