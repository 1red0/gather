import type {
  Attire,
  Decoration,
  Entertainment,
  OtherExpense,
  PaidInRon,
  PaidRecord,
  PhotoVideo,
  PlannerData,
  VenueChoice,
} from "@/lib/domain/records";
import { t, tn } from "@/lib/i18n";

import { formatDate } from "./format";
import { ownRate, restRate, ROUNDING_RON } from "./item-money";
import { choiceLabel } from "./resources";
import { menuCounts } from "./seating";
import type { ResourceKey } from "./resources";

export interface ExpenseRow {
  category: string;
  /** For other expenses and attire: their own category ("Rings", "Dress"), shown next to the main one. */
  subcategory?: string;
  item: string;
  basis: string;
  amount: number | null;
  /** The venue this row prices, for venue rows. */
  venueId?: number;
}

export interface VenueCost {
  venue: VenueChoice;
  type: VenueType;
  /** Null when nothing about it is priced yet. */
  cost: number | null;
}

export interface ExpenseReport {
  rows: ExpenseRow[];
  categories: Array<{ name: string; amount: number }>;
  total: number;
  /** The venues that count, one of each type: restaurant first, then City Hall and church. */
  venues: VenueCost[];
  /** Guests who replied yes: the restaurant's menus and drinks are for them. */
  confirmedCount: number;
  /** Children coming with those guests: each gets a children's menu (no drinks). */
  childrenCount: number;
  /** Everyone coming: the confirmed guests and their children. */
  guestCount: number;
  /** Menus for the vendors' teams (band, photographers), served by the restaurant. */
  teamMenus: { standard: number; vegetarian: number; total: number };
}

export interface VendorTeam {
  category: "Entertainment" | "Photo + video";
  item: string;
  standard: number;
  vegetarian: number;
}

const count = (value: unknown) => Math.max(0, Math.trunc(Number(value ?? 0)) || 0);

/** Entertainment and photo + video vendors whose team eats at the restaurant. */
export function vendorTeams(data: PlannerData): VendorTeam[] {
  const teams: VendorTeam[] = [];
  const add = (category: VendorTeam["category"], item: string, record: Entertainment | PhotoVideo) => {
    const standard = count(record.team_menus_standard);
    const vegetarian = count(record.team_menus_vegetarian);
    if (standard + vegetarian > 0) teams.push({ category, item, standard, vegetarian });
  };
  for (const item of data.entertainments) add("Entertainment", entertainmentLabel(item), item);
  for (const item of data["photo-videos"]) add("Photo + video", item.description || photoVideoLabel(item.type), item);
  return teams;
}

/** All vendor team menus together. */
export function teamMenuTotals(data: PlannerData) {
  const teams = vendorTeams(data);
  const standard = teams.reduce((sum, team) => sum + team.standard, 0);
  const vegetarian = teams.reduce((sum, team) => sum + team.vegetarian, 0);
  return { standard, vegetarian, total: standard + vegetarian };
}

export type VenueType = "restaurant" | "church" | "city_hall";
/** The order venues are listed in, by type. */
export const VENUE_ORDER: VenueType[] = ["restaurant", "city_hall", "church"];
export const venueType = (venue: VenueChoice): VenueType =>
  VENUE_ORDER.includes(venue.venue_type) ? venue.venue_type : "restaurant";

const photoVideoLabel = (type: string) => choiceLabel("photo_video_type", type);
const entertainmentLabel = (item: Entertainment) => item.description || choiceLabel("entertainment_type", item.type);
/** An other expense's category, in the current language ("Rings"). */
export const otherExpenseCategory = (item: OtherExpense) =>
  choiceLabel("other_expense_category", item.category ?? "other");
/** The category shown beside "Other", only when the name doesn't already stand in for it. */
const otherExpenseSubcategory = (item: OtherExpense) => (item.name ? otherExpenseCategory(item) : undefined);
/** What an other expense is called: its name, or its category when it has none. */
export const otherExpenseLabel = (item: OtherExpense) => (item.name ? item.name : otherExpenseCategory(item));
const OTHER_ORDER = ["rings", "invitations", "beauty", "transport", "favors", "documents", "other"];
/** Other expenses grouped by category, in the list's order (older data may not have the list). */
const otherExpenses = (data: PlannerData) =>
  [...(data["other-expenses"] ?? [])].sort(
    (left, right) =>
      OTHER_ORDER.indexOf(left.category ?? "other") - OTHER_ORDER.indexOf(right.category ?? "other") ||
      left.id - right.id,
  );
/** An attire item's category, in the current language ("Dress"). */
const attireCategory = (item: Attire) => choiceLabel("attire_category", item.attire_category ?? "other");
/** What an attire item is called: its details, or its category and who it is for ("Dress · Bride"). */
const attireLabel = (item: Attire) =>
  item.description ? item.description : `${attireCategory(item)} · ${choiceLabel("attire_type", item.attire_type)}`;
/** The category shown beside "Attire", only when the details stand in for it. */
const attireSubcategory = (item: Attire) => (item.description ? attireCategory(item) : undefined);
/** A decor item's category, in the current language ("Flowers"). */
const decorCategory = (item: Decoration) => choiceLabel("decoration_type", item.decoration_type ?? "other");
/** What a decor item is called: its details, or its category when it has none. */
const decorLabel = (item: Decoration) => (item.name ? item.name : decorCategory(item));
/** The category shown beside "Decor", only when the details stand in for it. */
const decorSubcategory = (item: Decoration) => (item.name ? decorCategory(item) : undefined);
const DECOR_ORDER = [
  "flowers",
  "lighting",
  "candles",
  "textiles",
  "tableware",
  "furniture",
  "backdrop",
  "signage",
  "other",
];
/** Decor grouped by category, in the list's order. */
const decorations = (data: PlannerData) =>
  [...data.decorations].sort(
    (left, right) =>
      DECOR_ORDER.indexOf(left.decoration_type ?? "other") - DECOR_ORDER.indexOf(right.decoration_type ?? "other") ||
      left.id - right.id,
  );

export const EXPENSE_CATEGORIES = ["Venue", "Attire", "Decor", "Entertainment", "Photo + video", "Other"] as const;

/** What was handed over for an item (in RON, see recordInRon). */
export const paidShown = (record: PaidInRon) => record.paid_shown ?? record.amount_paid ?? 0;
/** Venues that aren't the one picked for their type, but were paid something. */
const paidOptions = (data: PlannerData) => data.venues.filter((venue) => venue.is_option && paidShown(venue) > 0);

/** A church's or City Hall's fees, one by one. */
export const venueFees = (venue: VenueChoice): Array<{ name: string; amount: number }> =>
  Array.isArray(venue.fees)
    ? venue.fees.map((fee: { name?: unknown; amount?: unknown }) => ({
        name: String(fee?.name ?? ""),
        amount: Number(fee?.amount ?? 0),
      }))
    : [];

/** A restaurant's rate per menu; an empty one costs what the menu it stands in for costs (null: not priced). */
export function menuRates(venue: VenueChoice): {
  standard: number | null;
  vegetarian: number | null;
  child: number | null;
  childVegetarian: number | null;
  /** Vendor team menus, standard and vegetarian. */
  vendorStandard: number | null;
  vendorVegetarian: number | null;
} {
  const rate = (value: unknown) => (value == null || value === "" ? null : Number(value));
  const standard = rate(venue.price_menu_standard);
  const vegetarian = rate(venue.price_menu_vegetarian) ?? standard;
  return {
    standard,
    vegetarian,
    child: rate(venue.price_menu_child) ?? standard,
    childVegetarian: rate(venue.price_menu_child_vegetarian) ?? vegetarian,
    vendorStandard: rate(venue.price_menu_vendor) ?? standard,
    vendorVegetarian: rate(venue.price_menu_vendor) ?? vegetarian,
  };
}

export interface DrinksPrice {
  /** The price per person entered on the restaurant (null: not entered). */
  perPerson: number | null;
  /** True when that price is an estimate, not the contract's. */
  estimated: boolean;
  /** The final bill for all the drinks; null until it is known, or when the price per person is fixed. */
  final: number | null;
  /** The final bill split between the guests who replied yes; null without a bill or guests. */
  realPerPerson: number | null;
  /** Real minus estimated, per person; null when either is missing. */
  difference: number | null;
}

/** A restaurant's drinks: the price per person and, when it was an estimate, how the final bill compares. */
export function drinksPrice(
  venue: { price_drinks?: unknown; drinks_price_mode?: unknown; price_drinks_total?: unknown },
  confirmed: number,
): DrinksPrice {
  const price = (value: unknown) => (value == null || value === "" ? null : Number(value));
  const perPerson = price(venue.price_drinks);
  const estimated = venue.drinks_price_mode === "average_per_person";
  const final = estimated ? price(venue.price_drinks_total) : null;
  const realPerPerson = final == null || confirmed <= 0 ? null : final / confirmed;
  return {
    perPerson,
    estimated,
    final,
    realPerPerson,
    difference: realPerPerson == null || perPerson == null ? null : realPerPerson - perPerson,
  };
}

/** "8.00 RON less per person than estimated", in the money format given; null when there is nothing to compare. */
export function drinksDifference({ difference }: DrinksPrice, formatMoney: (value: number) => string): string | null {
  if (difference == null) return null;
  if (Math.abs(difference) < 0.005) return t("As estimated");
  const amount = formatMoney(Math.abs(difference));
  return difference > 0
    ? t("{amount} more per person than estimated", { amount })
    : t("{amount} less per person than estimated", { amount });
}

/**
 * Estimates the wedding's known costs. Item prices are taken as listed
 * (decor multiplies by quantity). One venue of each type is added (the others are
 * options, see venue-choice.ts; only what was already paid to them counts): the
 * restaurant charges menus and drinks for every guest who replied yes (or the
 * final drinks bill, once entered), the church and City Hall the fees listed on them. Other expenses are added as listed.
 */
export function buildExpenseReport(data: PlannerData, formatMoney: (value: number) => string): ExpenseReport {
  const rows: ExpenseRow[] = [];
  const add = (category: string, item: string, basis: string, amount: number | null, venueId?: number) =>
    rows.push({ category, item, basis, amount, venueId });
  const listed = (price: unknown) => (price == null ? t("Price not entered") : t("Listed price"));
  const amount = (price: unknown) => (price == null ? null : Number(price));

  for (const item of data.attires) {
    rows.push({
      category: "Attire",
      subcategory: attireSubcategory(item),
      item: attireLabel(item),
      basis: listed(item.price),
      amount: amount(item.price),
    });
  }
  for (const item of decorations(data)) {
    const quantity = item.quantity ?? 1;
    rows.push({
      category: "Decor",
      subcategory: decorSubcategory(item),
      item: decorLabel(item),
      basis:
        item.price == null
          ? t("Price not entered")
          : t("{n} × {price} each", { n: quantity, price: formatMoney(item.price) }),
      amount: item.price == null ? null : item.price * quantity,
    });
  }
  for (const item of data.entertainments) {
    add("Entertainment", entertainmentLabel(item), listed(item.price), amount(item.price));
  }
  for (const item of data["photo-videos"]) {
    add("Photo + video", item.description || photoVideoLabel(item.type), listed(item.price), amount(item.price));
  }
  for (const item of otherExpenses(data)) {
    rows.push({
      category: "Other",
      subcategory: otherExpenseSubcategory(item),
      item: otherExpenseLabel(item),
      basis: listed(item.price),
      amount: amount(item.price),
    });
  }

  const confirmed = data.guests.filter((guest) => guest.rsvp_status === "yes");
  const children = confirmed.reduce((sum, guest) => sum + (guest.children_count ?? 0), 0);
  // Children eat the children's standard or vegetarian menu.
  const menuCount = menuCounts(confirmed);
  const childrenLabel = (count: number) => tn(count, "{n} child", "{n} children");
  const guestsLabel = (count: number) => tn(count, "{n} guest", "{n} guests");
  const venues = data.venues
    .filter((venue) => !venue.is_option)
    .sort(
      (left, right) =>
        VENUE_ORDER.indexOf(venueType(left)) - VENUE_ORDER.indexOf(venueType(right)) || left.id - right.id,
    );
  // Vendor teams eat at the (first) restaurant, on its bill.
  const teams = vendorTeams(data);
  const teamRestaurant = venues.find((venue) => venueType(venue) === "restaurant");
  for (const venue of venues) {
    if (venueType(venue) !== "restaurant") {
      for (const fee of venueFees(venue))
        add("Venue", `${venue.name}: ${fee.name}`, t("Listed price"), fee.amount, venue.id);
      continue;
    }
    // An empty rate falls back: vegetarian to standard, the children's menu to
    // standard, a child's vegetarian menu to the (adult) vegetarian rate.
    const rates = menuRates(venue);
    const menus: Array<[string, number, unknown, (count: number) => string]> = [
      [t("Standard menus"), menuCount.standard, rates.standard, guestsLabel],
      [t("Vegetarian menus"), menuCount.vegetarian, rates.vegetarian, guestsLabel],
    ];
    if (menuCount.child > 0) menus.push([t("Children's menus"), menuCount.child, rates.child, childrenLabel]);
    if (menuCount.childVegetarian > 0)
      menus.push([t("Children's vegetarian menus"), menuCount.childVegetarian, rates.childVegetarian, childrenLabel]);
    for (const [label, count, rate, countLabel] of menus) {
      add(
        "Venue",
        `${venue.name}: ${label}`,
        rate == null
          ? t("Rate not entered")
          : t("{n} × {price} each", { n: countLabel(count), price: formatMoney(Number(rate)) }),
        rate == null ? null : count * Number(rate),
        venue.id,
      );
    }
    const drinks = drinksPrice(venue, confirmed.length);
    const drinksRate = drinks.perPerson;
    const finalBasis = () =>
      [
        drinks.realPerPerson == null
          ? t("Final price")
          : `${t("Final price")}: ${t("{n} × {price} each", { n: guestsLabel(confirmed.length), price: formatMoney(drinks.realPerPerson) })}`,
        ...(drinksRate == null ? [] : [t("estimated {price} each", { price: formatMoney(drinksRate) })]),
      ].join(" · ");
    add(
      "Venue",
      `${venue.name}: ${t("Drinks")}`,
      drinks.final != null
        ? finalBasis()
        : drinksRate == null
          ? t("Rate not entered")
          : `${drinks.estimated ? t("Estimated average") : t("Fixed open bar")}: ${t("{n} × {price} each", { n: guestsLabel(confirmed.length), price: formatMoney(drinksRate) })}`,
      drinks.final ?? (drinksRate == null ? null : confirmed.length * drinksRate),
      venue.id,
    );
    if (venue !== teamRestaurant) continue;
    for (const team of teams) {
      const parts: Array<[number, number | null, (price: string) => string]> = [
        [team.standard, rates.vendorStandard, (price) => t("{n} standard × {price} each", { n: team.standard, price })],
        [
          team.vegetarian,
          rates.vendorVegetarian,
          (price) => t("{n} vegetarian × {price} each", { n: team.vegetarian, price }),
        ],
      ];
      const used = parts.filter(([menus]) => menus > 0);
      const priced = used.every(([, rate]) => rate != null);
      add(
        "Venue",
        `${venue.name}: ${t("{vendor} team menus", { vendor: team.item })}`,
        priced ? used.map(([, rate, text]) => text(formatMoney(Number(rate)))).join(" + ") : t("Rate not entered"),
        priced ? used.reduce((sum, [menus, rate]) => sum + menus * Number(rate), 0) : null,
        venue.id,
      );
    }
  }
  // Money already paid to a venue that isn't the one picked is spent all the same.
  for (const venue of paidOptions(data))
    add("Venue", venue.name, t("Paid to a venue that isn't picked"), paidShown(venue));
  // No restaurant yet: the team menus are listed, not priced.
  if (!teamRestaurant) {
    for (const team of teams)
      add("Venue", t("{vendor} team menus", { vendor: team.item }), t("No restaurant yet"), null);
  }
  const venueCosts = venues.map((venue) => {
    const venueRows = rows.filter((row) => row.venueId === venue.id);
    // A church or City Hall with no fees costs nothing; a restaurant without rates is not priced yet.
    const priced = venueType(venue) !== "restaurant" || venueRows.some((row) => row.amount != null);
    return {
      venue,
      type: venueType(venue),
      cost: priced ? venueRows.reduce((sum, row) => sum + (row.amount ?? 0), 0) : null,
    };
  });

  const categories = EXPENSE_CATEGORIES.map((name) => ({
    name,
    amount: rows.filter((row) => row.category === name).reduce((sum, row) => sum + (row.amount ?? 0), 0),
  }));
  const total = rows.reduce((sum, row) => sum + (row.amount ?? 0), 0);
  return {
    rows,
    categories,
    total,
    venues: venueCosts,
    confirmedCount: confirmed.length,
    childrenCount: children,
    guestCount: confirmed.length + children,
    teamMenus: teamMenuTotals(data),
  };
}

// ---------------------------------------------------------------------------
// Payments and gifts
// ---------------------------------------------------------------------------

export interface PaymentLine {
  resource: string;
  id: number;
  category: string;
  /** For other expenses: their own category ("Rings"). */
  subcategory?: string;
  item: string;
  /** Estimated cost, or null when not priced. */
  cost: number | null;
  /** What was handed over, each payment at the rate of its day. */
  paid: number;
  /** The part of the cost not covered yet, at the rate chosen for the rest, never negative; null when not priced. */
  remaining: number | null;
  due_date: string | null;
  /** Its exchange rates in words, when any was chosen: one line each. */
  rates: string[];
  /**
   * "paid" only when the whole known cost is paid; "partial" when some money
   * was paid but the cost is not (or not yet known to be) covered.
   */
  status: PaymentStatus;
}

export type PaymentStatus = "paid" | "partial" | "unpaid";

export interface PaymentReport {
  lines: PaymentLine[];
  totalPaid: number;
  totalRemaining: number;
}

/** The exchange rates chosen for an item, in words; none while it follows today's. */
function chosenRates(record: PaidRecord): string[] {
  const own = ownRate(record);
  const rest = restRate(record);
  const lines: string[] = [];
  if (own !== null)
    lines.push(t("1 EUR = {rate} RON, from {date}", { rate: own.toFixed(4), date: formatDate(record.rate_on) }));
  if (record.rest_rate_on === "today" && own !== null) lines.push(t("Left to pay: today's rate"));
  else if (record.rest_rate_on && record.rest_rate_on !== "today" && rest !== null) {
    lines.push(
      t("Left to pay: 1 EUR = {rate} RON, from {date}", {
        rate: rest.toFixed(4),
        date: formatDate(record.rest_rate_on),
      }),
    );
  }
  return lines;
}

/**
 * What each vendor costs, what has been paid and what is still owed. A
 * venue's cost is its estimate (menus and drinks, or its fee).
 */
export function buildPaymentReport(data: PlannerData, report: ExpenseReport): PaymentReport {
  const lines: PaymentLine[] = [];
  // The restaurant's estimate counts only guests who replied yes, so while
  // others have not answered it can sit below what was already paid.
  const awaitingReplies = data.guests.some((guest) => guest.rsvp_status === "pending");
  const add = (
    resource: string,
    record: PaidRecord & PaidInRon,
    category: string,
    item: string,
    cost: number | null,
    perGuest = false,
  ) => {
    const covered = record.amount_paid ?? 0;
    const left = cost == null ? null : cost - covered < ROUNDING_RON ? 0 : (cost - covered) * (record.rest_scale ?? 1);
    const settled = cost != null && cost > 0 && left === 0 && !(perGuest && awaitingReplies);
    lines.push({
      resource,
      id: record.id,
      category,
      item,
      cost,
      paid: paidShown(record),
      remaining: left,
      due_date: record.due_date ?? null,
      rates: chosenRates(record),
      status: settled ? "paid" : covered > 0 ? "partial" : "unpaid",
    });
  };
  const price = (value: unknown) => (value == null ? null : Number(value));

  for (const { venue, type, cost } of report.venues)
    add("venues", venue, "Venue", venue.name, cost, type === "restaurant");
  // What was paid is all they cost: nothing more is owed to a venue that isn't picked.
  for (const venue of paidOptions(data)) {
    const paid = paidShown(venue);
    lines.push({
      resource: "venues",
      id: venue.id,
      category: "Venue",
      subcategory: t("Not picked"),
      item: venue.name,
      cost: paid,
      paid,
      remaining: 0,
      due_date: null,
      rates: [],
      status: "paid",
    });
  }
  for (const item of data.attires) {
    add("attires", item, "Attire", attireLabel(item), price(item.price));
    lines[lines.length - 1].subcategory = attireSubcategory(item);
  }
  for (const item of decorations(data)) {
    add("decorations", item, "Decor", decorLabel(item), item.price == null ? null : item.price * (item.quantity ?? 1));
    lines[lines.length - 1].subcategory = decorSubcategory(item);
  }
  for (const item of data.entertainments)
    add("entertainments", item, "Entertainment", entertainmentLabel(item), price(item.price));
  for (const item of data["photo-videos"])
    add("photo-videos", item, "Photo + video", item.description || photoVideoLabel(item.type), price(item.price));
  for (const item of otherExpenses(data)) {
    add("other-expenses", item, "Other", otherExpenseLabel(item), price(item.price));
    lines[lines.length - 1].subcategory = otherExpenseSubcategory(item);
  }

  // Open payments by due date first, then the rest.
  const sortKey = (line: PaymentLine) => (line.status === "paid" ? "2" : line.due_date ? `0${line.due_date}` : "1");
  lines.sort((left, right) => sortKey(left).localeCompare(sortKey(right)));
  return {
    lines,
    totalPaid: lines.reduce((sum, line) => sum + line.paid, 0),
    totalRemaining: lines.reduce((sum, line) => sum + (line.remaining ?? 0), 0),
  };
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

export interface GiftSummary {
  total: number;
  /** Guests with a gift recorded. */
  givers: number;
  /** Total gifts minus the estimated total cost. */
  balance: number;
  /** Estimated total cost per confirmed guest. */
  costPerGuest: number | null;
}

export function buildGiftSummary(data: PlannerData, report: ExpenseReport): GiftSummary {
  const withGift = data.guests.filter((guest) => guest.gift_amount != null && guest.gift_amount > 0);
  const total = withGift.reduce((sum, guest) => sum + Number(guest.gift_amount), 0);
  // Children count as guests here too.
  const confirmed = report.guestCount;
  return {
    total,
    givers: withGift.length,
    balance: total - report.total,
    costPerGuest: confirmed ? report.total / confirmed : null,
  };
}
