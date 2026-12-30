import { plainText } from "@/shared/client/format";
import { t } from "@/shared/i18n";

import type { Choice } from "./resource-config";

export const enumChoices = {
  guest_type: [
    ["family", "Family"],
    ["friend", "Friend"],
    ["godparent", "Godparent"],
    ["bride", "Bride"],
    ["groom", "Groom"],
  ],
  guest_side: [
    ["bride", "Bride's side"],
    ["groom", "Groom's side"],
    ["both", "Both sides"],
    ["none", "No side"],
  ],
  menu_type: [
    ["standard", "Standard"],
    ["vegetarian", "Vegetarian"],
  ],
  rsvp_status: [
    ["yes", "Coming"],
    ["no", "Not coming"],
    ["pending", "Awaiting reply"],
  ],
  drinks_price_mode: [
    ["fixed_per_person", "Fixed per person · open bar"],
    ["average_per_person", "Estimated average per person"],
  ],
  table_type: [
    ["guests", "Guests"],
    ["parents", "Parents"],
    ["wedding_party", "Wedding party"],
  ],
  attire_category: [
    ["dress", "Dress"],
    ["suit", "Suit"],
    ["shirt", "Shirt"],
    ["shoes", "Shoes"],
    ["accessories", "Accessories"],
    ["jewelry", "Jewelry"],
    ["alterations", "Alterations"],
    ["other", "Other"],
  ],
  attire_type: [
    ["bride", "Bride"],
    ["groom", "Groom"],
    ["common", "Shared"],
  ],
  decoration_type: [
    ["flowers", "Flowers"],
    ["lighting", "Lighting"],
    ["candles", "Candles"],
    ["textiles", "Linens & textiles"],
    ["tableware", "Tableware"],
    ["furniture", "Furniture"],
    ["backdrop", "Arches & backdrops"],
    ["signage", "Signs & table numbers"],
    ["other", "Other"],
  ],
  entertainment_type: [
    ["music", "Music"],
    ["objects", "Objects"],
    ["other", "Other"],
  ],
  booking_status: [
    ["asked", "Quote requested"],
    ["offer", "Quote received"],
    ["booked", "Booked"],
    ["declined", "Turned down"],
  ],
  currency: [
    ["RON", "RON · lei"],
    ["EUR", "EUR · euro"],
  ],
  venue_type: [
    ["restaurant", "Restaurant"],
    ["church", "Church"],
    ["city_hall", "City Hall"],
  ],
  other_expense_category: [
    ["rings", "Rings"],
    ["invitations", "Invitations & stationery"],
    ["beauty", "Hair & makeup"],
    ["transport", "Transport"],
    ["favors", "Guest favors"],
    ["documents", "Documents & fees"],
    ["other", "Other"],
  ],
  photo_video_type: [
    ["photography", "Photography"],
    ["videography", "Videography"],
    ["photo_video", "Photo + video package"],
    ["other", "Other"],
  ],
} satisfies Record<string, Choice[]>;

export const translateChoices = (list: readonly Choice[]): Choice[] =>
  list.map(([value, label]) => [value, t(label)] as const);

/** The values of a fixed list with their labels, in the current language. */
export function choices(name: keyof typeof enumChoices): Choice[] {
  return translateChoices(enumChoices[name]);
}

/** The label of one value of a fixed list ("photo_video" → "Photo + video package"). */
export function choiceLabel(name: keyof typeof enumChoices, value: unknown): string {
  const label = (enumChoices[name] as readonly Choice[]).find(([option]) => option === value)?.[1];
  return label ? t(label) : plainText(value);
}
