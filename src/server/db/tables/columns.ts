import type { ColumnType } from "kysely";

import type { Currency } from "@/shared/domain/currency";
import type { BookingStatus } from "@/shared/domain/enums";

/**
 * Booleans are stored as INTEGER 0/1 on SQLite and BOOLEAN on Postgres.
 * Always write 0/1 (Postgres accepts both as boolean input) and read with
 * `Boolean(value)`.
 */
export type DbBoolean = ColumnType<boolean | number, 0 | 1, 0 | 1>;

/** What every venue, vendor and item that is paid for has. */
export interface PaidItemColumns {
  /** The currency this must be paid in; its prices are in it. */
  currency: ColumnType<Currency, Currency | undefined, Currency>;
  /** The day whose BNR rate converts it (YYYY-MM-DD); null for today's rate. */
  rate_on: ColumnType<string | null, string | null | undefined, string | null>;
  /** RON for 1 EUR on `rate_on`; null without a day, or until that rate is known. */
  rate: ColumnType<number | null, number | null | undefined, number | null>;
  /** The same for what is left to pay: a day, "today", or null for the item's own rate. */
  rest_rate_on: ColumnType<string | null, string | null | undefined, string | null>;
  rest_rate: ColumnType<number | null, number | null | undefined, number | null>;
  /** Not used any more: what was paid is in the payments table. Kept as it was before that table. */
  amount_paid: ColumnType<number | null, number | null | undefined, number | null>;
  due_date: ColumnType<string | null, string | null | undefined, string | null>;
  /** The instalments still to pay, as JSON: see planned_payments in shared/domain/schemas/payments.ts. */
  planned_payments: ColumnType<string | null, string | null | undefined, string | null>;
  /** Private notes for the couple; never shown on RSVP links. */
  notes: ColumnType<string | null, string | null | undefined, string | null>;
}

/** What a vendor or item has besides: a venue is picked on the Event page instead. */
export interface PurchaseColumns extends PaidItemColumns {
  /** Null for what was saved before there was a choice: it is booked. */
  booking_status: ColumnType<BookingStatus | null, BookingStatus | null | undefined, BookingStatus>;
  /** Who it is from, and how to reach them. */
  vendor_name: ColumnType<string | null, string | null | undefined, string | null>;
  contact_phone: ColumnType<string | null, string | null | undefined, string | null>;
  contact_email: ColumnType<string | null, string | null | undefined, string | null>;
}

/** Epoch milliseconds. Postgres returns BIGINT as a string, so read with Number(). */
export type Millis = ColumnType<number | string, number, number>;
