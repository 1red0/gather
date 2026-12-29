import type { menuCounts } from "@/features/seating/model/seating";
import type { VenueChoice } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { itemAt } from "@/shared/item-at";

import type { ExpenseRow } from "./expense-report";
import { drinksPrice, menuRates, type DrinksPrice, type MenuRates } from "./restaurant-prices";
import type { VendorTeam } from "./vendor-teams";
import { venueType } from "./venues";

type FormatMoney = (value: number) => string;

/** Who the restaurant feeds, as its bill counts them. */
export interface RestaurantParty {
  /** Guests who replied yes, without their children: they get drinks too. */
  confirmed: number;
  menus: ReturnType<typeof menuCounts>;
  /** The vendors' teams that eat here. */
  teams: VendorTeam[];
}

const guestsLabel = (count: number) => tn(count, "{n} guest", "{n} guests");
const childrenLabel = (count: number) => tn(count, "{n} child", "{n} children");

/** "80 guests × 250.00 RON each". */
const times = (counted: string, price: number, formatMoney: FormatMoney) =>
  t("{n} × {price} each", { n: counted, price: formatMoney(price) });

interface Line {
  label: string;
  basis: string;
  amount: number | null;
}

function menuLine(label: string, count: number, rate: number | null, basis: (rate: number) => string): Line {
  return rate == null
    ? { label, basis: t("Rate not entered"), amount: null }
    : { label, basis: basis(rate), amount: count * rate };
}

/** The guests' menus; the children's only when children come. */
function menuLines({ menus }: RestaurantParty, rates: MenuRates, formatMoney: FormatMoney): Line[] {
  const line = (label: string, count: number, rate: number | null, countLabel: (count: number) => string) =>
    menuLine(label, count, rate, (price) => times(countLabel(count), price, formatMoney));
  return [
    line(t("Standard menus"), menus.standard, rates.standard, guestsLabel),
    line(t("Vegetarian menus"), menus.vegetarian, rates.vegetarian, guestsLabel),
    ...(menus.child > 0 ? [line(t("Children's menus"), menus.child, rates.child, childrenLabel)] : []),
    ...(menus.childVegetarian > 0
      ? [line(t("Children's vegetarian menus"), menus.childVegetarian, rates.childVegetarian, childrenLabel)]
      : []),
  ];
}

/** "Final price: 80 guests × 95.00 RON each · estimated 100.00 RON each". */
function finalDrinksBasis({ perPerson, realPerPerson }: DrinksPrice, confirmed: number, formatMoney: FormatMoney) {
  const final = t("Final price");
  const real = realPerPerson == null ? final : `${final}: ${times(guestsLabel(confirmed), realPerPerson, formatMoney)}`;
  if (perPerson == null) return real;
  return `${real} · ${t("estimated {price} each", { price: formatMoney(perPerson) })}`;
}

/** The final bill once it is entered; until then the price per person for every guest who replied yes. */
function drinksLine(venue: VenueChoice, confirmed: number, formatMoney: FormatMoney): Line {
  const label = t("Drinks");
  const drinks = drinksPrice(venue, confirmed);
  if (drinks.final != null)
    return { label, basis: finalDrinksBasis(drinks, confirmed, formatMoney), amount: drinks.final };
  const mode = drinks.estimated ? t("Estimated average") : t("Fixed open bar");
  return menuLine(
    label,
    confirmed,
    drinks.perPerson,
    (price) => `${mode}: ${times(guestsLabel(confirmed), price, formatMoney)}`,
  );
}

/** One vendor's team: its standard and vegetarian menus together, priced only when both rates are known. */
function teamLine(team: VendorTeam, rates: MenuRates, formatMoney: FormatMoney): Line {
  const label = t("{vendor} team menus", { vendor: team.item });
  const lines = [
    menuLine(label, team.standard, rates.vendorStandard, (rate) =>
      t("{n} standard × {price} each", { n: team.standard, price: formatMoney(rate) }),
    ),
    menuLine(label, team.vegetarian, rates.vendorVegetarian, (rate) =>
      t("{n} vegetarian × {price} each", { n: team.vegetarian, price: formatMoney(rate) }),
    ),
  ].filter((_line, index) => itemAt([team.standard, team.vegetarian], index) > 0);
  if (lines.some((line) => line.amount == null)) return { label, basis: t("Rate not entered"), amount: null };
  return {
    label,
    basis: lines.map((line) => line.basis).join(" + "),
    amount: lines.reduce((sum, line) => sum + (line.amount ?? 0), 0),
  };
}

function restaurantLines(venue: VenueChoice, party: RestaurantParty, formatMoney: FormatMoney): Line[] {
  const rates = menuRates(venue);
  return [
    ...menuLines(party, rates, formatMoney),
    drinksLine(venue, party.confirmed, formatMoney),
    ...party.teams.map((team) => teamLine(team, rates, formatMoney)),
  ];
}

/** The fees listed on a church or City Hall. */
const feeLines = (venue: VenueChoice): Line[] =>
  venue.fees.map((fee) => ({ label: fee.name, basis: t("Listed price"), amount: fee.amount }));

/** What one venue adds to the budget. */
export function venueRows(venue: VenueChoice, party: RestaurantParty, formatMoney: FormatMoney): ExpenseRow[] {
  const lines = venueType(venue) === "restaurant" ? restaurantLines(venue, party, formatMoney) : feeLines(venue);
  return lines.map(({ label, basis, amount }) => ({
    category: "Venue",
    item: `${venue.name}: ${label}`,
    basis,
    amount,
    venueId: venue.id,
  }));
}
