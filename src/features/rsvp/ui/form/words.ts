import type { MenuType } from "@/shared/domain/enums";
import { formatDate } from "@/shared/client/format";
import { t } from "@/shared/i18n";

import { isForSeveral, namesOn, type RsvpLink } from "../../model/rsvp-link";

/** The two menus a guest chooses from. */
export const guestMenus = (): Array<[MenuType, string]> => [
  ["standard", t("Standard")],
  ["vegetarian", t("Vegetarian")],
];

export const weddingDay = ({ event }: RsvpLink): string => formatDate(event?.event_date);

/** No comma after the names; one guest gets the singular greeting ("Dragă"). */
export const dearGuests = (link: RsvpLink): string =>
  isForSeveral(link) ? t("Dear {names}", { names: namesOn(link) }) : t("Dear {name}", { name: namesOn(link) });

/** "We'll be there" / "I can't make it" for one place of several. */
export function placeAnswer(yes: boolean, several: boolean): string {
  if (several) return yes ? t("We'll be there") : t("We can't make it");
  return yes ? t("I'll be there") : t("I can't make it");
}

/** "Yes, we'll be there" / "Sorry, I can't make it" for the only place. */
export function onlyAnswer(yes: boolean, several: boolean): string {
  if (several) return yes ? t("Yes, we'll be there") : t("Sorry, we can't make it");
  return yes ? t("Yes, I'll be there") : t("Sorry, I can't make it");
}
