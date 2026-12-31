import type { ColumnType, Generated, Selectable } from "kysely";

import type { CeremonyAnswer, GuestSide, GuestType, MenuType, RsvpStatus } from "@/shared/domain/enums";

import type { DbBoolean } from "./columns";

/*
 * The tables listed in EVENT_TABLES (event-scope.ts) also have an `event_id`,
 * the wedding each row belongs to. It isn't in these types because queries
 * never deal with it: it is filled in and filtered on for them.
 */

export interface GuestsTable {
  id: Generated<number>;
  name: string;
  guest_type: GuestType;
  guest_side: GuestSide;
  phone: string | null;
  partner_id: number | null;
  plus_one: DbBoolean;
  rsvp_status: RsvpStatus;
  table_id: number | null;
  menu_type: MenuType;
  gift_amount: ColumnType<number | null, number | null | undefined, number | null>;
  gift_amount_eur: ColumnType<number | null, number | null | undefined, number | null>;
  rsvp_token: ColumnType<string | null, string | null | undefined, string | null>;
  rsvp_responded_at: ColumnType<number | string | null, number | null | undefined, number | null>;
  /** The answer came through the RSVP link; false for one the couple set. */
  rsvp_by_link: ColumnType<boolean | number, 0 | 1 | undefined, 0 | 1>;
  /** The couple sent them their link, or copied it to send it. */
  rsvp_sent: ColumnType<boolean | number, 0 | 1 | undefined, 0 | 1>;
  /** Invited to the religious ceremony (everyone comes to the restaurant). */
  attends_church: ColumnType<boolean | number, 0 | 1 | undefined, 0 | 1>;
  /** Invited to the civil ceremony at City Hall. */
  attends_city_hall: ColumnType<boolean | number, 0 | 1 | undefined, 0 | 1>;
  /** The guest's own answer for the church ceremony (null: no answer yet). */
  church_answer: ColumnType<CeremonyAnswer | null, CeremonyAnswer | null | undefined, CeremonyAnswer | null>;
  /** The guest's own answer for City Hall (null: no answer yet). */
  city_hall_answer: ColumnType<CeremonyAnswer | null, CeremonyAnswer | null | undefined, CeremonyAnswer | null>;
  /** No longer used: every guest may bring children (kept for older history entries). */
  children_allowed: ColumnType<boolean | number, 0 | 1 | undefined, 0 | 1>;
  /** Children coming with this guest: not on the list, but they take seats. */
  children_count: ColumnType<number, number | undefined, number>;
  /** JSON list of each child's menu ("child", "standard", "vegetarian"); as long as children_count. */
  children_menus: ColumnType<string | null, string | null | undefined, string | null>;
  /** No longer used: every single guest may name a plus-one (kept for older history entries). */
  plus_one_allowed: ColumnType<boolean | number, 0 | 1 | undefined, 0 | 1>;
  /** This plus-one was added by their guest through the RSVP link. */
  added_by_rsvp: ColumnType<boolean | number, 0 | 1 | undefined, 0 | 1>;
  /** Private notes for the couple; never shown on RSVP links. */
  notes: ColumnType<string | null, string | null | undefined, string | null>;
  /** Allergies or a diet, in their words: for the restaurant. The guest sees and changes it on their link. */
  diet: ColumnType<string | null, string | null | undefined, string | null>;
  /** The message the guest left the couple with their RSVP answer (on the link holder). */
  rsvp_message: ColumnType<string | null, string | null | undefined, string | null>;
  /** The guest holding the RSVP link this guest still answers on after leaving that holder's pair there. */
  rsvp_group_id: ColumnType<number | null, number | null | undefined, number | null>;
}

export type GuestRow = Selectable<GuestsTable>;
