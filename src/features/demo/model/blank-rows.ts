/** The tables of the demo's wedding, and what a new row of each starts as. */
import type { PlanFeature, Room } from "@/features/seating/model/room/types";
import type { ApiRecord } from "@/shared/client/api";
import type { Guest, SeatingTable } from "@/shared/domain/records";

/** RON for a euro, on any day of the demo. */
export const DEMO_RATE = 5.2;

/** The rows of each table, named as in the database. */
export type DemoTable =
  | "guests"
  | "tables"
  | "venues"
  | "attires"
  | "decorations"
  | "entertainments"
  | "photo_videos"
  | "other_expenses"
  | "tasks"
  | "day_moments"
  | "event_details"
  | "room_plan"
  | "room_features";
/** Rows the demo changes by the name of their fields, as the server does. */
export type DemoGuest = Guest & ApiRecord;
export type DemoSeatingTable = SeatingTable & ApiRecord;
export type DemoRows = Record<Exclude<DemoTable, "guests" | "tables" | "room_plan" | "room_features">, ApiRecord[]> & {
  guests: DemoGuest[];
  tables: DemoSeatingTable[];
  room_plan: Array<Room & ApiRecord>;
  room_features: Array<PlanFeature & ApiRecord>;
};
/** One row of a table. */
export type DemoRow<Name extends DemoTable> = DemoRows[Name][number];

const PAID = {
  currency: "RON",
  rate_on: null,
  rate: null,
  rest_rate_on: null,
  rest_rate: null,
  planned_payments: [],
  due_date: null,
  notes: null,
  payments: [],
};

const PURCHASE = { ...PAID, booking_status: "booked", vendor_name: null, contact_phone: null, contact_email: null };

/** Every field of a new row, before the form's own: what the API answers with (tests/demo/answers.test.ts compares them). */
export const BLANK: Record<DemoTable, Record<string, unknown>> = {
  guests: {
    name: "",
    guest_type: "friend",
    guest_side: "both",
    phone: null,
    partner_id: null,
    plus_one: false,
    rsvp_status: "pending",
    table_id: null,
    menu_type: "standard",
    gift_amount: null,
    gift_amount_eur: null,
    rsvp_token: null,
    rsvp_responded_at: null,
    rsvp_by_link: false,
    rsvp_sent: false,
    attends_church: false,
    attends_city_hall: false,
    church_answer: null,
    city_hall_answer: null,
    children_count: 0,
    children_menus: [],
    added_by_rsvp: false,
    diet: null,
    notes: null,
    rsvp_message: null,
    rsvp_group_id: null,
  },
  tables: {
    table_number: 0,
    name: null,
    table_type: "guests",
    capacity: 10,
    notes: null,
    plan_x: null,
    plan_y: null,
    plan_rotation: null,
    plan_shape: null,
    plan_locked: false,
  },
  venues: {
    ...PAID,
    name: "",
    venue_type: "restaurant",
    address: null,
    contact_email: null,
    contact_phone: null,
    contact_website: null,
    map_url: null,
    capacity: null,
    price_menu_standard: null,
    price_menu_vegetarian: null,
    price_menu_child: null,
    price_menu_child_vegetarian: null,
    price_menu_vendor: null,
    price_drinks: null,
    drinks_price_mode: "fixed_per_person",
    price_drinks_total: null,
    fees: [],
  },
  attires: { ...PURCHASE, attire_type: "common", attire_category: "other", description: null, price: null },
  decorations: { ...PURCHASE, name: "", description: null, price: null, quantity: null, decoration_type: "other" },
  entertainments: {
    ...PURCHASE,
    type: "other",
    description: null,
    price: null,
    team_menus_standard: null,
    team_menus_vegetarian: null,
  },
  photo_videos: {
    ...PURCHASE,
    type: "other",
    description: null,
    contact_website: null,
    price: null,
    team_menus_standard: null,
    team_menus_vegetarian: null,
  },
  other_expenses: { ...PURCHASE, name: "", category: "other", description: null, link: null, price: null },
  day_moments: { time: "", title: "", place: null, assignee: null, details: null },
  tasks: { title: "", due_date: null, due_time: null, assignee: null, done: false, notes: null },
  event_details: {},
  room_plan: { width: 20, length: 14 },
  room_features: { kind: "other", label: null, x: 0, y: 0, width: 2, length: 2, rotation: 0 },
};
