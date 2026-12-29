import { z } from "zod";

import { DRINKS_PRICE_MODES, VENUE_TYPES } from "../enums";
import {
  optionalCount,
  optionalEmail,
  optionalMoney,
  optionalNotes,
  optionalText,
  optionalWebLink,
  requiredText,
  updateShape,
} from "./fields";
import { paymentShape } from "./payments";

/** Most fees one venue can list. */
export const MAX_VENUE_FEES = 30;

const venueFeeSchema = z.strictObject({
  name: requiredText.max(120),
  amount: z.number().min(0),
});

/** Stored as a JSON list in the venues.fees column; an empty list is stored as null. */
const venueFeesSchema = z
  .array(venueFeeSchema)
  .max(MAX_VENUE_FEES, `At most ${MAX_VENUE_FEES} fees per venue`)
  .nullish()
  .transform((fees) => (fees?.length ? JSON.stringify(fees) : null));

const venueShape = {
  name: requiredText,
  venue_type: z.enum(VENUE_TYPES),
  address: optionalText,
  map_url: optionalWebLink("The map link must start with http:// or https://"),
  contact_email: optionalEmail,
  contact_phone: optionalText,
  contact_website: optionalText,
  capacity: optionalCount,
  price_menu_standard: optionalMoney,
  /** Empty: priced like the standard menu. */
  price_menu_vegetarian: optionalMoney,
  /** Children's menu; empty: children are priced like the standard menu. */
  price_menu_child: optionalMoney,
  /** A child's vegetarian menu; empty: priced like the vegetarian menu. */
  price_menu_child_vegetarian: optionalMoney,
  /** Vendor team menus; empty: priced like the standard or vegetarian menu. */
  price_menu_vendor: optionalMoney,
  price_drinks: optionalMoney,
  drinks_price_mode: z.enum(DRINKS_PRICE_MODES),
  /** The final drinks bill, all guests together; used only with an estimated price per person. */
  price_drinks_total: optionalMoney,
  /** Fees of a church or City Hall, one by one (restaurants are priced per guest). */
  fees: venueFeesSchema,
  notes: optionalNotes,
  ...paymentShape,
};

export const venueCreateSchema = z.strictObject({
  ...venueShape,
  venue_type: venueShape.venue_type.default("restaurant"),
  drinks_price_mode: venueShape.drinks_price_mode.default("fixed_per_person"),
});

export const venueUpdateSchema = z.strictObject(updateShape(venueShape));
