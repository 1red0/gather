import type { VenueChoice } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

const entered = (value: unknown) => (value == null || value === "" ? null : Number(value));

export interface MenuRates {
  standard: number | null;
  vegetarian: number | null;
  child: number | null;
  childVegetarian: number | null;
  /** Vendor team menus, standard and vegetarian. */
  vendorStandard: number | null;
  vendorVegetarian: number | null;
}

/** A restaurant's rate per menu; an empty one costs what the menu it stands in for costs (null: not priced). */
export function menuRates(venue: VenueChoice): MenuRates {
  const standard = entered(venue.price_menu_standard);
  const vegetarian = entered(venue.price_menu_vegetarian) ?? standard;
  return {
    standard,
    vegetarian,
    child: entered(venue.price_menu_child) ?? standard,
    childVegetarian: entered(venue.price_menu_child_vegetarian) ?? vegetarian,
    vendorStandard: entered(venue.price_menu_vendor) ?? standard,
    vendorVegetarian: entered(venue.price_menu_vendor) ?? vegetarian,
  };
}

/** What one guest costs: the standard menu, and the drinks when they have a price. */
export function pricePerPerson(venue: VenueChoice): { total: number; hasDrinks: boolean } | null {
  const { standard } = menuRates(venue);
  if (standard === null) return null;
  const drinks = entered(venue.price_drinks);
  return { total: standard + (drinks ?? 0), hasDrinks: drinks !== null };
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
  const perPerson = entered(venue.price_drinks);
  const estimated = venue.drinks_price_mode === "average_per_person";
  const final = estimated ? entered(venue.price_drinks_total) : null;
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
