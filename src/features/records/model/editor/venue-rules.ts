import type { FormRules } from "./form-state";
import type { Values } from "./values";

/** Venue fields that only matter for the restaurant (menus and drinks). */
const PARTY_ONLY_FIELDS = [
  "price_menu_standard",
  "price_menu_vegetarian",
  "price_menu_child",
  "price_menu_child_vegetarian",
  "price_menu_vendor",
  "price_drinks",
  "drinks_price_mode",
  "price_drinks_total",
];

/** Church and City Hall venues list fees instead of menus and drinks. */
export function venueRules(values: Values): Partial<FormRules> {
  if ((values.venue_type || "restaurant") !== "restaurant") return { hidden: PARTY_ONLY_FIELDS };
  // A fixed price per person has no other final price.
  return { hidden: values.drinks_price_mode === "average_per_person" ? ["fees"] : ["fees", "price_drinks_total"] };
}
