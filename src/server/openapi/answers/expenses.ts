import type { Selectable } from "kysely";
import { z } from "zod";

import type { Payment } from "../../../features/expenses/server/payments";
import { type Attachment, ATTACHMENT_TYPE_LIST } from "../../../shared/domain/attachments";
import { CURRENCIES, type ExchangeRate } from "../../../shared/domain/currency";
import {
  ATTIRE_CATEGORIES,
  ATTIRE_TYPES,
  BOOKING_STATUSES,
  type BookingStatus,
  DECORATION_TYPES,
  DRINKS_PRICE_MODES,
  ENTERTAINMENT_TYPES,
  OTHER_EXPENSE_CATEGORIES,
  PAID_TABLES,
  PHOTO_VIDEO_TYPES,
  VENUE_TYPES,
} from "../../../shared/domain/enums";
import type * as Db from "../../db/tables/expenses";
import type { DayMomentsTable, TasksTable } from "../../db/tables/weddings";
import { changeId, count, day, id, millis, number, text, time } from "./fields";
import { guest } from "./guests";
import { table } from "./seating";
import { bytes } from "./weddings";

// ---------------------------------------------------------------------------
// Vendors, expenses and tasks
// ---------------------------------------------------------------------------

const rate = number.describe("RON for 1 EUR on that day; null without a day, or until BNR's rate is known.");

export const payment = z.strictObject({
  id,
  paid_on: day,
  amount: z.number(),
  currency: z.enum(CURRENCIES),
  rate: number.describe("RON for 1 EUR on that day; null until BNR's rate is known."),
  note: text,
}) satisfies z.ZodType<Payment>;

const paidShape = {
  currency: z.enum(CURRENCIES).describe("What its prices are in."),
  rate_on: day.nullable().describe("The day whose rate converts it; null for today's."),
  rate,
  rest_rate_on: z
    .union([z.literal("today"), day])
    .nullable()
    .describe("The same for what is left to pay; null for the rate above."),
  rest_rate: rate,
  planned_payments: z
    .array(z.strictObject({ due_on: day, amount: z.number(), note: text }))
    .describe("The instalments still to pay, soonest first, in its own currency."),
  due_date: day.nullable().describe("When what the instalments don't cover is due."),
  notes: text,
  payments: z.array(payment),
};

const purchaseShape = {
  booking_status: z.enum(BOOKING_STATUSES).describe("Only what is booked counts in the budget."),
  vendor_name: text.describe("The supplier or the shop."),
  contact_phone: text,
  contact_email: text,
  ...paidShape,
};

/** An instalment that isn't paid yet. */
interface PlannedPayment {
  due_on: string;
  amount: number;
  note: string | null;
}

/** A stored row as features/records/server returns it. */
type Paid<Table> = Omit<Selectable<Table>, "amount_paid" | "fees" | "planned_payments"> & {
  payments: Payment[];
  planned_payments: PlannedPayment[];
};
type Purchase<Table> = Omit<Paid<Table>, "booking_status"> & { booking_status: BookingStatus };

export const venue = z.strictObject({
  id,
  name: z.string(),
  venue_type: z.enum(VENUE_TYPES),
  address: text,
  map_url: text,
  contact_email: text,
  contact_phone: text,
  contact_website: text,
  capacity: count,
  price_menu_standard: number,
  price_menu_vegetarian: number,
  price_menu_child: number,
  price_menu_child_vegetarian: number,
  price_menu_vendor: number,
  price_drinks: number,
  drinks_price_mode: z.enum(DRINKS_PRICE_MODES),
  price_drinks_total: number,
  fees: z.array(z.strictObject({ name: z.string(), amount: z.number() })),
  ...paidShape,
}) satisfies z.ZodType<Paid<Db.VenuesTable> & { fees: Array<{ name: string; amount: number }> }>;

export const attire = z.strictObject({
  id,
  attire_type: z.enum(ATTIRE_TYPES),
  attire_category: z.enum(ATTIRE_CATEGORIES),
  description: text,
  price: number,
  ...purchaseShape,
}) satisfies z.ZodType<Purchase<Db.AttiresTable>>;

export const decoration = z.strictObject({
  id,
  name: z.string(),
  description: text,
  price: number,
  quantity: count,
  decoration_type: z.enum(DECORATION_TYPES),
  ...purchaseShape,
}) satisfies z.ZodType<Purchase<Db.DecorationsTable>>;

const teamMenus = { team_menus_standard: count, team_menus_vegetarian: count };

export const entertainment = z.strictObject({
  id,
  type: z.enum(ENTERTAINMENT_TYPES),
  description: text,
  price: number,
  ...teamMenus,
  ...purchaseShape,
}) satisfies z.ZodType<Purchase<Db.EntertainmentsTable>>;

export const photoVideo = z.strictObject({
  id,
  type: z.enum(PHOTO_VIDEO_TYPES),
  description: text,
  contact_website: text,
  price: number,
  ...teamMenus,
  ...purchaseShape,
}) satisfies z.ZodType<Purchase<Db.PhotoVideosTable>>;

export const otherExpense = z.strictObject({
  id,
  name: z.string(),
  category: z.enum(OTHER_EXPENSE_CATEGORIES),
  description: text,
  link: text,
  price: number,
  ...purchaseShape,
}) satisfies z.ZodType<Purchase<Db.OtherExpensesTable>>;

export const task = z.strictObject({
  id,
  title: z.string(),
  due_date: day.nullable(),
  due_time: time,
  assignee: text,
  done: z.boolean(),
  notes: text,
}) satisfies z.ZodType<Selectable<TasksTable>>;

export const dayMoment = z.strictObject({
  id,
  time: z.string().describe("HH:MM. The hours before 05:00 are the night after the wedding day."),
  title: z.string(),
  place: text,
  assignee: text,
  details: text,
}) satisfies z.ZodType<Selectable<DayMomentsTable>>;

export const addedTasks = z.strictObject({ added: z.int(), change_id: changeId });

export const overview = z.strictObject({
  guests: z.array(guest),
  tables: z.array(table),
  venues: z.array(venue),
  attires: z.array(attire),
  decorations: z.array(decoration),
  entertainments: z.array(entertainment),
  "photo-videos": z.array(photoVideo),
  "other-expenses": z.array(otherExpense),
  tasks: z.array(task),
});

export const attachment = z.strictObject({
  id,
  item_table: z.enum(PAID_TABLES),
  item_id: id,
  payment_id: count.describe("The payment it proves; null when it belongs to the item itself."),
  file_name: z.string(),
  content_type: z.enum(ATTACHMENT_TYPE_LIST),
  size: bytes,
  created_at: millis,
}) satisfies z.ZodType<Attachment>;

export const startedUpload = z.strictObject({
  id,
  upload_url: z
    .string()
    .describe("Where to `PUT` the file: the file store, or a path of this API on a server without one."),
});

export const exchangeRate = z.strictObject({
  rate: z.number().describe("RON for 1 EUR."),
  date: day.nullable().describe("The day it was published; null for the fallback."),
  source: z.enum(["BNR", "ECB", "Fallback"]),
}) satisfies z.ZodType<ExchangeRate>;

export const foundExchangeRate = exchangeRate.nullable().describe("Null when BNR's rate of that day can't be had.");
