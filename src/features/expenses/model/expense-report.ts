import { menuCounts } from "@/features/seating/model/seating";
import type { PlannerData, VenueChoice } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import { EXPENSE_CATEGORIES, itemCost, pricedItems, type ExpenseCategory, type PricedItem } from "./priced-items";
import { teamMenuTotals, vendorTeams, type VendorTeam } from "./vendor-teams";
import { venueRows } from "./venue-rows";
import { countedVenues, paidOptions, paidShown, venueType, type VenueType } from "./venues";

export interface ExpenseRow {
  category: ExpenseCategory;
  /** For other expenses and attire: their own category ("Rings", "Dress"), shown next to the main one. */
  subcategory?: string | undefined;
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
  categories: Array<{ name: ExpenseCategory; amount: number }>;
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

const totalOf = (rows: ExpenseRow[]) => rows.reduce((sum, row) => sum + (row.amount ?? 0), 0);

function itemRow(item: PricedItem, formatMoney: (value: number) => string): ExpenseRow {
  const { category, subcategory, price, quantity } = item;
  const listed =
    quantity === undefined || price == null
      ? t("Listed price")
      : t("{n} × {price} each", { n: quantity, price: formatMoney(price) });
  return {
    category,
    subcategory,
    item: item.item,
    basis: price == null ? t("Price not entered") : listed,
    amount: itemCost(item),
  };
}

/** Money already paid to a venue that isn't the one picked is spent all the same. */
const paidOptionRows = (data: PlannerData): ExpenseRow[] =>
  paidOptions(data).map((venue) => ({
    category: "Venue",
    item: venue.name,
    basis: t("Paid to a venue that isn't picked"),
    amount: paidShown(venue),
  }));

/** The vendors' teams while there is no restaurant to feed them: listed, not priced. */
const unfedTeamRows = (teams: VendorTeam[]): ExpenseRow[] =>
  teams.map((team) => ({
    category: "Venue",
    item: t("{vendor} team menus", { vendor: team.item }),
    basis: t("No restaurant yet"),
    amount: null,
  }));

function venueCost(venue: VenueChoice, rows: ExpenseRow[]): VenueCost {
  const own = rows.filter((row) => row.venueId === venue.id);
  const type = venueType(venue);
  // A church or City Hall with no fees costs nothing; a restaurant without rates is not priced yet.
  const priced = type !== "restaurant" || own.some((row) => row.amount != null);
  return { venue, type, cost: priced ? totalOf(own) : null };
}

/**
 * Estimates the wedding's known costs. Item prices are taken as listed
 * (decor multiplies by quantity). One venue of each type is added (the others are
 * options, see venue-choice.ts; only what was already paid to them counts): the
 * restaurant charges menus and drinks for every guest who replied yes (or the
 * final drinks bill, once entered), the church and City Hall the fees listed on them. Other expenses are added as listed.
 */
export function buildExpenseReport(data: PlannerData, formatMoney: (value: number) => string): ExpenseReport {
  const guests = data.guests.filter((guest) => guest.rsvp_status === "yes");
  const confirmed = guests.length;
  const children = guests.reduce((sum, guest) => sum + guest.children_count, 0);
  const menus = menuCounts(guests);
  const teams = vendorTeams(data);
  const venues = countedVenues(data);
  // Vendor teams eat at the (first) restaurant, on its bill.
  const teamRestaurant = venues.find((venue) => venueType(venue) === "restaurant");
  const rows = [
    ...pricedItems(data).map((item) => itemRow(item, formatMoney)),
    ...venues.flatMap((venue) =>
      venueRows(venue, { confirmed, menus, teams: venue === teamRestaurant ? teams : [] }, formatMoney),
    ),
    ...paidOptionRows(data),
    ...(teamRestaurant ? [] : unfedTeamRows(teams)),
  ];
  return {
    rows,
    categories: EXPENSE_CATEGORIES.map((name) => ({
      name,
      amount: totalOf(rows.filter((row) => row.category === name)),
    })),
    total: totalOf(rows),
    venues: venues.map((venue) => venueCost(venue, rows)),
    confirmedCount: confirmed,
    childrenCount: children,
    guestCount: confirmed + children,
    teamMenus: teamMenuTotals(teams),
  };
}
