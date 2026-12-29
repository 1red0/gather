import type { Selectable } from "kysely";
import { z } from "zod";

import type { HistoryEntry } from "../audit";
import type { PublicUser } from "../auth/users";
import type * as Db from "../db/types";
import type { Account, AccountPassword } from "../../shared/domain/accounts";
import type { Invitation as InvitePreview, Invite, NewInvite } from "../../shared/domain/invites";
import type { AddedMember, Member, MemberPassword } from "../../shared/domain/members";
import type { OwnAccount } from "../../shared/domain/own-account";
import type { StorageOverview, WeddingStorage } from "../../shared/domain/storage";
import type { OwnWeddingLimit, UsualWeddingLimit } from "../../shared/domain/wedding-limit";
import type { OpenedWedding, Wedding } from "../../shared/domain/weddings";
import type { Contact } from "../../features/privacy/server/contact";
import type { WeddingBudget } from "../../shared/domain/schemas";
import type { CeremonyDetails, EventDetails } from "../../features/event/server/event";
import type { Guest } from "../../features/guests/server/guest-model";
import type { Invitation } from "../../features/guests/server/rsvp/invitation";
import type { Payment } from "../../features/expenses/server/payments";
import type { RoomPlan } from "../../features/seating/server/room";
import type { TableSummary } from "../../features/seating/server/tables";

import { ATTACHMENT_TYPE_LIST, type Attachment } from "../../shared/domain/attachments";
import { CURRENCIES, type ExchangeRate } from "../../shared/domain/currency";
import {
  ATTIRE_CATEGORIES,
  ATTIRE_TYPES,
  CEREMONIES,
  CEREMONY_ANSWERS,
  CHILD_MENU_TYPES,
  DECORATION_TYPES,
  DRINKS_PRICE_MODES,
  ENTERTAINMENT_TYPES,
  GUEST_SIDES,
  GUEST_TYPES,
  INVITATION_DESIGNS,
  LETTERINGS,
  LOOKS,
  MATERIALS,
  MENU_TYPES,
  OTHER_EXPENSE_CATEGORIES,
  PAID_TABLES,
  PALETTES,
  PHOTO_VIDEO_TYPES,
  RECEIPT_ACCESS,
  ROOM_FEATURE_KINDS,
  RSVP_STATUSES,
  TABLE_SHAPES,
  TABLE_TYPES,
  USER_ROLES,
  VENUE_TYPES,
} from "../../shared/domain/enums";

/*
 * What the API answers with, for its OpenAPI definition: the `@response` in the
 * comments of the routes names these. Nothing in the app reads them.
 * `satisfies` ties each to the type its service returns, and the tests check
 * every answer they get against them (tests/helpers.ts), where a field that
 * isn't listed fails too. next-openapi-gen loads this file without knowing the
 * `@/` alias: only types are imported through it.
 */

const id = z.int();
const text = z.string().nullable();
const count = z.int().nullable();
const number = z.number().nullable();
const day = z.iso.date();
const time = z.string().nullable().describe("24-hour time, as 16:30.");
const millis = z.int().describe("Milliseconds since 1970 (UTC).");
const role = z.enum(USER_ROLES);
const receipts = z.enum(RECEIPT_ACCESS).describe("What they may do with the files of expenses.");
const palette = z.enum(PALETTES);
const look = z.enum(LOOKS);
const lettering = z.enum(LETTERINGS);
const material = z.enum(MATERIALS);
const changeId = z.int().nullable().describe("The history entry to undo it by; null when nothing changed.");
const temporaryPassword = z.string().describe("Temporary, and shown only this once.");

export const ok = z.strictObject({ ok: z.literal(true) });
export const okWithChange = z.strictObject({ ok: z.literal(true), change_id: changeId });
export const errorAnswer = z.strictObject({ detail: z.string().describe("What went wrong, in English.") });
export const health = z.strictObject({ ok: z.literal(true), database: z.enum(["sqlite", "postgres"]) });
export const csvFile = z.string();

// ---------------------------------------------------------------------------
// Accounts and sign-in
// ---------------------------------------------------------------------------

const publicUser = {
  id,
  username: z.string(),
  must_change_password: z
    .literal(true)
    .optional()
    .describe(
      "Present while they still use a temporary password: everything else is refused until they choose their own.",
    ),
};

export const signedUp = z.strictObject(publicUser) satisfies z.ZodType<PublicUser>;
export const signedUpWithGoogle = z.strictObject({ ...publicUser, next: z.string().describe("The page to go to.") });
export const signedIn = z.strictObject({
  ...publicUser,
  role,
  palette,
  look,
  lettering,
  material,
  weddings: z.int().describe("How many weddings they can open."),
}) satisfies z.ZodType<PublicUser>;

export const me = z.strictObject({
  ...publicUser,
  email: text.describe("Null until they add one."),
  role: role.describe("In the open wedding."),
  receipts,
  wedding: z
    .strictObject({ id, name: z.string() })
    .nullable()
    .describe("The one that is open; null when they are in none."),
  weddings: z.int().describe("How many weddings they can open."),
  master: z.literal(true).optional().describe("Present for the master account only."),
}) satisfies z.ZodType<PublicUser>;

export const username = z.strictObject({ username: z.string() });
export const email = z.strictObject({ email: z.string() });

export const ownAccount = z.strictObject({
  master: z.boolean().describe("The master account can't be deleted."),
  has_password: z.boolean(),
  confirmed: z.boolean().describe("Whether they have just confirmed with Google that it's them."),
  weddings: z
    .array(
      z.strictObject({ id, name: z.string(), can_stay: z.boolean().describe("Whether another admin could keep it.") }),
    )
    .describe("Those that are theirs to delete."),
}) satisfies z.ZodType<OwnAccount>;

export const googleLink = z.strictObject({
  available: z.boolean().describe("Whether this server has Google sign-in set up."),
  confirmed: z.boolean(),
  email: text,
  linked: z.boolean(),
  has_password: z.boolean(),
});
export const googleAddress = z.strictObject({ url: z.url().describe("The page of Google's to open.") });
export const newGoogleAccount = z.strictObject({
  email: z.string(),
  username: z.string().describe("A free one to start from."),
  has_account: z.boolean().describe("An account here has this email already: Google can only be linked to it."),
  next: z.string(),
});

export const account = z.strictObject({
  id,
  username: z.string(),
  email: text,
  google: z.boolean().describe("Whether they can sign in with Google."),
  master: z.boolean(),
  created_at: millis,
  last_login_at: millis.nullable(),
  temp_password_expires_at: millis.nullable(),
  wedding_limit: count.describe("How many weddings they may own; null for the usual limit."),
  blocked_at: millis.nullable(),
  weddings: z.array(z.strictObject({ id, name: z.string(), role, owner: z.boolean() })),
}) satisfies z.ZodType<Account>;
export const accountPassword = z.strictObject({
  account,
  password: temporaryPassword,
}) satisfies z.ZodType<AccountPassword>;
export const usualLimit = z.strictObject({ limit: z.int() }) satisfies z.ZodType<UsualWeddingLimit>;
export const contact = z.strictObject({ name: text, email: text }) satisfies z.ZodType<Contact>;

// ---------------------------------------------------------------------------
// Weddings and who is in them
// ---------------------------------------------------------------------------

export const wedding = z.strictObject({
  id,
  name: z.string(),
  date: day.nullable(),
  palette,
  role,
  mine: z.boolean().describe("They own it."),
  member: z.boolean().describe("False only for the master account, which sees the others too."),
  owner: text,
  can_delete: z.boolean(),
}) satisfies z.ZodType<Wedding>;
export const openedWedding = z.strictObject({
  id,
  palette,
  look,
  lettering,
  material,
}) satisfies z.ZodType<OpenedWedding>;
export const ownLimit = z.strictObject({
  limit: count.describe("Null for the master account, which has none."),
  contact_email: text,
}) satisfies z.ZodType<OwnWeddingLimit>;

const bytes = z.int().describe("In bytes.");
export const weddingStorage = z.strictObject({
  used: bytes,
  removed: bytes.describe("The part of `used` that can still be brought back, in bytes."),
  limit: bytes,
  contact_email: text,
}) satisfies z.ZodType<WeddingStorage>;
export const storageOverview = z.strictObject({
  total: bytes,
  used: bytes,
  weddings: z.array(z.strictObject({ id, used: bytes, limit: bytes })),
}) satisfies z.ZodType<StorageOverview>;

export const member = z.strictObject({
  id,
  username: z.string(),
  owner: z.boolean(),
  role,
  receipts,
  last_login_at: millis.nullable(),
  temp_password_expires_at: millis.nullable(),
}) satisfies z.ZodType<Member>;
export const memberPassword = z.strictObject({
  member,
  password: temporaryPassword,
}) satisfies z.ZodType<MemberPassword>;
export const addedMember = z.strictObject({
  member,
  password: temporaryPassword
    .nullable()
    .describe("Temporary, and shown only this once; null for someone who had an account."),
}) satisfies z.ZodType<AddedMember>;

export const invite = z.strictObject({ id, role, receipts, expires_at: millis }) satisfies z.ZodType<Invite>;
export const newInvite = z.strictObject({
  invite,
  token: z.string().describe("The last part of the link, /invite/{token}. Shown only this once."),
}) satisfies z.ZodType<NewInvite>;
export const invitePreview = z.strictObject({
  wedding: z.string(),
  role,
  expires_at: millis,
  username: text.describe("Who is signed in, if anyone."),
  joined: z.boolean().describe("They can open this wedding already."),
}) satisfies z.ZodType<InvitePreview>;

// ---------------------------------------------------------------------------
// Guests and tables
// ---------------------------------------------------------------------------

const ceremonyAnswer = z.enum(CEREMONY_ANSWERS).nullable().describe("Null until they answer.");
const childrenMenus = z.array(z.enum(CHILD_MENU_TYPES)).describe("One for each child.");

export const guest = z.strictObject({
  id,
  name: z.string(),
  guest_type: z.enum(GUEST_TYPES),
  guest_side: z.enum(GUEST_SIDES),
  phone: text,
  partner_id: count.describe("The guest this one brings as their plus-one."),
  plus_one: z.boolean(),
  rsvp_status: z.enum(RSVP_STATUSES),
  table_id: count,
  menu_type: z.enum(MENU_TYPES),
  gift_amount: number.describe("In RON."),
  rsvp_token: text.describe("The last part of their RSVP link, once they have one."),
  rsvp_responded_at: millis.nullable(),
  attends_church: z.boolean().describe("Invited to the church ceremony."),
  attends_city_hall: z.boolean().describe("Invited to the civil ceremony."),
  church_answer: ceremonyAnswer,
  city_hall_answer: ceremonyAnswer,
  children_count: z.int(),
  children_menus: childrenMenus,
  added_by_rsvp: z.boolean().describe("A plus-one their guest named on the RSVP link."),
  notes: text,
  rsvp_message: text.describe("What they wrote to the couple with their answer."),
  rsvp_group_id: count.describe(
    "The guest whose RSVP link this one answers on, after one of the pair came and the other didn't.",
  ),
}) satisfies z.ZodType<Guest>;
export const rsvpToken = z.strictObject({ token: z.string().describe("The last part of the link, /rsvp/{token}.") });

export const table = z.strictObject({
  id,
  table_number: z.int(),
  name: text,
  table_type: z.enum(TABLE_TYPES),
  capacity: z.int(),
  notes: text,
  plan_x: number.describe("The table's centre on the room plan, in metres; null until it is placed."),
  plan_y: number,
  plan_rotation: number.describe("Degrees clockwise."),
  plan_shape: z.enum(TABLE_SHAPES).nullable(),
  occupied: z.int().describe("Seats taken, children included."),
  available_seats: z.int(),
}) satisfies z.ZodType<TableSummary & Db.TableRow>;
export const tableAvailable = z.boolean().describe("Whether it has a free seat.");
export const tableOccupancy = z.int().describe("Seats taken, children included.");

export const roomFeature = z.strictObject({
  id,
  kind: z.enum(ROOM_FEATURE_KINDS),
  label: text,
  x: z.number(),
  y: z.number(),
  width: z.number(),
  length: z.number(),
  rotation: z.number(),
}) satisfies z.ZodType<Db.RoomFeatureRow>;
const roomPlanShape = {
  width: z.number().describe("In metres, like every length here."),
  length: z.number(),
  saved: z.boolean().describe("False while this is the size a plan starts with."),
  features: z.array(roomFeature),
};
export const roomPlan = z.strictObject(roomPlanShape) satisfies z.ZodType<RoomPlan>;
export const savedRoomPlan = z.strictObject({ ...roomPlanShape, change_id: changeId });
export const placedTables = z.strictObject({ tables: z.array(table), change_id: changeId });
export const savedRoomFeature = z.strictObject({ feature: roomFeature, change_id: changeId });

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
  due_date: day.nullable(),
  notes: text,
  payments: z.array(payment),
};
/** A stored row as simple-resource.ts returns it. */
type Paid<Table> = Omit<Selectable<Table>, "amount_paid" | "fees"> & { payments: Payment[] };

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
  ...paidShape,
}) satisfies z.ZodType<Paid<Db.AttiresTable>>;

export const decoration = z.strictObject({
  id,
  name: z.string(),
  description: text,
  price: number,
  quantity: count,
  decoration_type: z.enum(DECORATION_TYPES),
  ...paidShape,
}) satisfies z.ZodType<Paid<Db.DecorationsTable>>;

const teamMenus = { team_menus_standard: count, team_menus_vegetarian: count };

export const entertainment = z.strictObject({
  id,
  type: z.enum(ENTERTAINMENT_TYPES),
  description: text,
  price: number,
  ...teamMenus,
  ...paidShape,
}) satisfies z.ZodType<Paid<Db.EntertainmentsTable>>;

export const photoVideo = z.strictObject({
  id,
  type: z.enum(PHOTO_VIDEO_TYPES),
  description: text,
  contact_email: text,
  contact_phone: text,
  contact_website: text,
  price: number,
  ...teamMenus,
  ...paidShape,
}) satisfies z.ZodType<Paid<Db.PhotoVideosTable>>;

export const otherExpense = z.strictObject({
  id,
  name: z.string(),
  category: z.enum(OTHER_EXPENSE_CATEGORIES),
  description: text,
  link: text,
  price: number,
  ...paidShape,
}) satisfies z.ZodType<Paid<Db.OtherExpensesTable>>;

export const task = z.strictObject({
  id,
  title: z.string(),
  due_date: day.nullable(),
  done: z.boolean(),
  notes: text,
}) satisfies z.ZodType<Selectable<Db.TasksTable>>;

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

// ---------------------------------------------------------------------------
// The event, its looks and its invitation
// ---------------------------------------------------------------------------

const placeShape = { location_name: text, location_address: text, location_url: text.describe("A map link.") };
export const ceremony = z.strictObject({
  venue_id: count,
  date: day.nullable().describe("Null for the event's date."),
  time,
  ...placeShape,
}) satisfies z.ZodType<CeremonyDetails>;
export const eventDetails = z.strictObject({
  event_date: day.nullable(),
  event_time: time,
  venue_id: count,
  ...placeShape,
  church: ceremony,
  city_hall: ceremony,
}) satisfies z.ZodType<EventDetails>;

export const chosenPalette = z.strictObject({ palette });
export const savedPalette = z.strictObject({ palette, change_id: changeId });
export const chosenLook = z.strictObject({ look });
export const savedLook = z.strictObject({ look, change_id: changeId });
export const chosenLettering = z.strictObject({ lettering });
export const savedLettering = z.strictObject({ lettering, change_id: changeId });
export const chosenMaterial = z.strictObject({ material });
export const savedMaterial = z.strictObject({ material, change_id: changeId });

const budgetShape = {
  amount: z.number().nullable().describe("The most to spend in all; null without a budget."),
  currency: z.enum(CURRENCIES),
};
export const weddingBudget = z.strictObject(budgetShape) satisfies z.ZodType<WeddingBudget>;
export const savedWeddingBudget = z.strictObject({ ...budgetShape, change_id: changeId });

const invitationShape = {
  design: z.enum(INVITATION_DESIGNS).nullable().describe("Null while links open the form directly."),
  names: text,
  message: text,
};
export const invitationSettings = z.strictObject({
  ...invitationShape,
  suggested_names: text.describe("The bride's and groom's, from the guest list."),
  event_date: day.nullable(),
});
export const savedInvitation = z.strictObject({ ...invitationShape, change_id: changeId });

export const rsvpInvitation = z.strictObject({
  guests: z
    .array(
      z.strictObject({
        id,
        name: z.string(),
        menu_type: z.enum(MENU_TYPES),
        rsvp_status: z.enum(RSVP_STATUSES),
        always_attending: z.boolean(),
        coming: z
          .boolean()
          .describe("They come to the party or to a ceremony; true for everyone before the first answer."),
      }),
    )
    .describe("The people invited on this link."),
  responded_at: millis.nullable(),
  answered: z.boolean(),
  change_deadline: day.nullable().describe("The last day the link takes an answer."),
  can_change: z.boolean(),
  palette,
  card: z
    .strictObject({ design: z.enum(INVITATION_DESIGNS), names: z.string(), message: text })
    .nullable()
    .describe("What the link opens with; null opens the form."),
  event: z.strictObject({ event_date: day.nullable(), event_time: time, ...placeShape }),
  places: z
    .array(z.strictObject({ kind: z.enum(["restaurant", ...CEREMONIES]), date: day.nullable(), time, ...placeShape }))
    .describe("In the order of the day."),
  ceremony_answers: z
    .strictObject({ church: ceremonyAnswer.optional(), city_hall: ceremonyAnswer.optional() })
    .describe("Holds only the ceremonies on this invitation."),
  children_count: z.int(),
  children_menus: childrenMenus,
  plus_one_allowed: z.boolean(),
  plus_one: z
    .strictObject({ id, name: z.string(), menu_type: z.enum(MENU_TYPES), with_guest_id: id })
    .nullable()
    .describe("The plus-one named on this link, and the guest who brings them."),
  message: text,
}) satisfies z.ZodType<Invitation>;

// ---------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------

const snapshots = z.array(
  z.strictObject({
    table: z.string(),
    id,
    row: z.record(z.string(), z.unknown()).nullable().describe("The stored row; null when it didn't exist."),
  }),
);
export const historyEntry = z.strictObject({
  id,
  at: millis,
  actor: z.string().describe("The username of whoever made the change, or RSVP link."),
  action: z.string(),
  entity: z.string(),
  entity_id: count,
  summary: z.string(),
  before: snapshots,
  after: snapshots,
  undone_at: millis.nullable(),
}) satisfies z.ZodType<Omit<HistoryEntry, "before" | "after">>;
