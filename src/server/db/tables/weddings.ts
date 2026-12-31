import type { ColumnType, Generated } from "kysely";

import type { Currency } from "@/shared/domain/currency";
import type {
  BudgetAccess,
  InvitationDesign,
  Lettering,
  Look,
  Material,
  Palette,
  ReceiptAccess,
  UserRole,
} from "@/shared/domain/enums";

import type { DbBoolean, Millis } from "./columns";

/** A wedding, with planning data and members of its own. Its date and places are in event_details. */
export interface EventsTable {
  id: Generated<number>;
  name: string;
  /** Its owner: whoever made it or was handed it. Null once that account is deleted. */
  created_by: number | null;
  created_at: Millis;
  /** How much its receipts may take; null for the usual limit (domain/storage.ts). */
  storage_limit_mb: ColumnType<number | null, number | null | undefined, number | null>;
  /** When its owner cancelled it (features/weddings/server/cancelling.ts); null while it takes place. */
  cancelled_at: ColumnType<number | string | null, number | null | undefined, number | null>;
}

/** Who may open a wedding, and what they may do in it. */
export interface EventMembersTable {
  id: Generated<number>;
  event_id: number;
  user_id: number;
  /** See USER_ROLES. */
  role: UserRole;
  /** What they may do with receipts; nothing unless it is given. */
  receipts: ColumnType<ReceiptAccess, ReceiptAccess | undefined, ReceiptAccess>;
  /** Whether they see the budget and the gifts. */
  budget: BudgetAccess;
  created_at: Millis;
  /** When the wedding was offered to them, to own; null unless they still have to answer. */
  offered_at: ColumnType<number | string | null, number | null | undefined, number | null>;
}

/** A link that makes whoever signs in through it first a member of a wedding. */
export interface EventInvitesTable {
  id: Generated<number>;
  event_id: number;
  /** SHA-256 (hex) of the token in the link. */
  token_hash: string;
  role: UserRole;
  receipts: ReceiptAccess;
  budget: BudgetAccess;
  /** Who it is for, until it is used. */
  name: string | null;
  /** The link works only while they manage the wedding (features/weddings/server/invites.ts). */
  created_by: number;
  created_at: Millis;
  expires_at: Millis;
  /** Who used it, as a member (event_members): it works for nobody else, and goes when they leave. */
  member_id: number | null;
}

/** Members' links to follow the calendar from an app of their own (features/calendar/server/calendar-link.ts). */
export interface CalendarLinksTable {
  id: Generated<number>;
  /** Whose it is (event_members): it goes when they leave. */
  member_id: number;
  /** SHA-256 (hex) of the token in the link. */
  token_hash: string;
}

/** The wedding's date, time and venue (a single row per wedding). */
export interface EventDetailsTable {
  id: Generated<number>;
  /** ISO date (YYYY-MM-DD). */
  event_date: string | null;
  /** 24-hour time (HH:MM). */
  event_time: string | null;
  /** Where it takes place; name, address and map link come from the venue. */
  venue_id: number | null;
  /** Religious ceremony; its date defaults to the event date when empty. */
  church_venue_id: ColumnType<number | null, number | null | undefined, number | null>;
  church_date: ColumnType<string | null, string | null | undefined, string | null>;
  church_time: ColumnType<string | null, string | null | undefined, string | null>;
  /** Civil ceremony; its date defaults to the event date when empty. */
  city_hall_venue_id: ColumnType<number | null, number | null | undefined, number | null>;
  city_hall_date: ColumnType<string | null, string | null | undefined, string | null>;
  city_hall_time: ColumnType<string | null, string | null | undefined, string | null>;
  /** The wedding's colours, in the app, on RSVP pages and in PDFs. */
  palette: Generated<Palette>;
  /** How the app is decorated. */
  look: Generated<Look>;
  /** What titles are written in. */
  lettering: Generated<Lettering>;
  /** What pages and cards look made of. */
  material: Generated<Material>;
  /** What guests' RSVP links open with; null opens the form. */
  invitation_design: ColumnType<InvitationDesign | null, InvitationDesign | null | undefined, InvitationDesign | null>;
  /** The couple's names as they stand on it. */
  invitation_names: ColumnType<string | null, string | null | undefined, string | null>;
  /** Their own words on it; null shows the usual ones. */
  invitation_message: ColumnType<string | null, string | null | undefined, string | null>;
  /** Whom guests call with questions, on their RSVP links; null until it is set. */
  questions_phone: ColumnType<string | null, string | null | undefined, string | null>;
  /** The most they want to spend in all; null until they set it. */
  budget_amount: ColumnType<number | null, number | null | undefined, number | null>;
  /** What it was typed in; null without a budget. */
  budget_currency: ColumnType<Currency | null, Currency | null | undefined, Currency | null>;
  /** The date guests knew before it was changed; null when it wasn't, or nobody had a link yet. */
  previous_date: ColumnType<string | null, string | null | undefined, string | null>;
  /** When it was changed: whoever answered later has seen the new one. */
  date_changed_at: ColumnType<number | string | null, number | null | undefined, number | null>;
  /** The couple put the dashboard's list of first steps away. Written as 0/1, like every DbBoolean. */
  first_steps_hidden: ColumnType<boolean | number, 0 | 1 | undefined, 0 | 1>;
}

export interface TasksTable {
  id: Generated<number>;
  title: string;
  /** ISO date (YYYY-MM-DD). */
  due_date: string | null;
  /** HH:MM, when the day has an hour. */
  due_time: string | null;
  /** Who takes care of it, as typed: "Ana, Mihai". */
  assignee: string | null;
  done: DbBoolean;
  notes: string | null;
}

/** Something that happens on the wedding day; the ceremonies and the party are in `event_details`. */
export interface DayMomentsTable {
  id: Generated<number>;
  /** HH:MM; the small hours are the night after. */
  time: string;
  title: string;
  place: string | null;
  /** Who is in charge, as typed. */
  assignee: string | null;
  details: string | null;
}

export interface AuditLogTable {
  id: Generated<number>;
  at: Millis;
  user_id: number | null;
  /** Username, or a label such as "RSVP link" for public changes. */
  actor: string;
  action: string;
  entity: string;
  entity_id: number | null;
  summary: string;
  before_rows: string;
  after_rows: string;
  undone_at: Millis | null;
  /** The open form that added this, as the browser named it (SAVE_HEADER). */
  save_id: string | null;
}
