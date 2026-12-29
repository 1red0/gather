import { z } from "zod";

import { ATTACHMENT_TYPE_LIST, MAX_ATTACHMENT_BYTES } from "./attachments";
import { CURRENCIES } from "./currency";
import {
  ATTIRE_CATEGORIES,
  ATTIRE_TYPES,
  CEREMONIES,
  CHILD_MENU_TYPES,
  INVITATION_DESIGNS,
  LETTERINGS,
  LOOKS,
  MATERIALS,
  MAX_CHILDREN,
  MAX_COUPLE_NAMES,
  MAX_INVITATION_MESSAGE,
  RECEIPT_ACCESS,
  USER_ROLES,
  CEREMONY_ANSWERS,
  DECORATION_TYPES,
  DRINKS_PRICE_MODES,
  ENTERTAINMENT_TYPES,
  OTHER_EXPENSE_CATEGORIES,
  PAID_TABLES,
  PALETTES,
  GUEST_SIDES,
  GUEST_TYPES,
  MENU_TYPES,
  PHOTO_VIDEO_TYPES,
  ROOM_FEATURE_KINDS,
  RSVP_STATUSES,
  DEFAULT_TABLE_CAPACITY,
  MAX_TABLE_NUMBER,
  MAX_TABLE_SEATS,
  MIN_TABLE_SEATS,
  TABLE_SHAPES,
  TABLE_TYPES,
  VENUE_TYPES,
  isCoupleType,
} from "./enums";
import { MAX_STORAGE_MB } from "./storage";
import { MAX_WEDDINGS_PER_ACCOUNT } from "./wedding-limit";

// ---------------------------------------------------------------------------
// Shared field rules
// ---------------------------------------------------------------------------

/** Common phone formatting is allowed; 7-15 digits are required. */
export const phoneSchema = z
  .string()
  .trim()
  .refine((value) => /^\+?[0-9().\s-]+$/.test(value), "Phone number contains unsupported characters")
  .refine((value) => {
    const digits = value.replace(/\D/g, "").length;
    return digits >= 7 && digits <= 15;
  }, "Phone number must contain between 7 and 15 digits");

const requiredText = z.string().trim().min(1, "Must not be empty");
const optionalText = z
  .string()
  .trim()
  .nullish()
  .transform((value) => value || null);
/** Private notes for the couple; never shown to guests. */
export const MAX_NOTES_LENGTH = 5000;
/** Longest message a guest can leave with their RSVP answer. */
export const MAX_RSVP_MESSAGE_LENGTH = 1000;
const optionalNotes = z
  .string()
  .trim()
  .max(MAX_NOTES_LENGTH)
  .nullish()
  .transform((value) => value || null);
const optionalPhone = phoneSchema.nullish().transform((value) => value ?? null);
const optionalEmail = z
  .email()
  .nullish()
  .transform((value) => value ?? null);
const optionalMoney = z
  .number()
  .finite()
  .min(0)
  .nullish()
  .transform((value) => value ?? null);
const optionalCount = z
  .number()
  .int()
  .min(0)
  .nullish()
  .transform((value) => value ?? null);
const optionalId = z
  .number()
  .int()
  .positive()
  .nullish()
  .transform((value) => value ?? null);
/** A calendar date as YYYY-MM-DD. */
const optionalDate = z.iso
  .date()
  .nullish()
  .transform((value) => value ?? null);

/** The page of a list, from the query string. */
export const paginationSchema = z.object({
  offset: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(1000).default(25),
});

/** Most payments one item can list. */
export const MAX_PAYMENTS = 60;
/** One payment as the couple enters it; the server adds that day's rate. */
export const paymentSchema = z.strictObject({
  /** An existing payment of this item; left out for a new one. */
  id: z.number().int().positive().optional(),
  paid_on: z.iso.date(),
  amount: z.number().finite().positive("A payment must be more than 0"),
  currency: z.enum(CURRENCIES),
  note: z
    .string()
    .trim()
    .max(200)
    .nullish()
    .transform((value) => value || null),
});
export type PaymentInput = z.infer<typeof paymentSchema>;

/** A receipt about to be uploaded for an expense, or for one of its payments. */
export const attachmentSchema = z.strictObject({
  item_table: z.enum(PAID_TABLES),
  item_id: z.number().int().positive(),
  payment_id: z.number().int().positive().nullable().optional(),
  file_name: z.string().trim().min(1).max(200),
  content_type: z.enum(ATTACHMENT_TYPE_LIST, "This isn't a photo, PDF or Word document the app can keep"),
  size: z.number().int().positive("The file is empty").max(MAX_ATTACHMENT_BYTES, "The file is larger than 8 MB"),
});
export type AttachmentInput = z.infer<typeof attachmentSchema>;

/** What an account may do (Members page). */
export const memberUpdateSchema = z
  .strictObject({ role: z.enum(USER_ROLES).optional(), receipts: z.enum(RECEIPT_ACCESS).optional() })
  .refine((change) => change.role !== undefined || change.receipts !== undefined, "Nothing to change");

/** Someone new, whose first password the server makes, or someone who has an account. */
export const memberCreateSchema = z.strictObject({
  username: z.string().max(256),
  role: z.enum(USER_ROLES),
  receipts: z.enum(RECEIPT_ACCESS).default("none"),
  existing_account: z.boolean().default(false),
});

/** What the person who uses an invite link may do. */
export const inviteCreateSchema = z.strictObject({
  role: z.enum(USER_ROLES),
  receipts: z.enum(RECEIPT_ACCESS).default("none"),
});

/** What the master account lets someone do in a wedding. */
export const accountAccessSchema = z.strictObject({ role: z.enum(USER_ROLES) });

/** A new account in no wedding, made by the master account; the server makes its first password. */
export const accountCreateSchema = z.strictObject({ username: z.string().max(256) });

const weddingLimit = z.int().min(1).max(MAX_WEDDINGS_PER_ACCOUNT);
/** How many weddings an account may own, unless it has a limit of its own. */
export const weddingLimitSchema = z.strictObject({ limit: weddingLimit });

/** What the master account changes about an account, one thing at a time; null removes the email, or brings the usual limit back. */
export const accountUpdateSchema = z.union([
  z.strictObject({ email: z.string().max(1024).nullable() }),
  z.strictObject({ wedding_limit: weddingLimit.nullable() }),
  z.strictObject({ blocked: z.boolean() }),
]);

const weddingName = requiredText.max(80);
export const weddingCreateSchema = z.strictObject({ name: weddingName, date: optionalDate });
export type WeddingInput = z.infer<typeof weddingCreateSchema>;
/** A wedding's new name, or its name typed again to delete it. */
export const weddingNameSchema = z.strictObject({ name: weddingName });
/** How much a wedding's receipts may take, in MB. The most depends on the total (services/storage.ts). */
export const storageLimitSchema = z.strictObject({ limit_mb: z.int().min(1).max(MAX_STORAGE_MB) });
/** How much all the weddings' receipts may take together. */
export const storageTotalSchema = z.strictObject({ total_mb: z.int().min(1).max(MAX_STORAGE_MB) });

/** Who runs the app and where to write to them, as the privacy notice shows it. */
export const contactSchema = z.strictObject({
  name: optionalText.pipe(z.string().max(120).nullable()),
  email: z.string().trim().pipe(z.email().max(254)),
});
export type ContactInput = z.infer<typeof contactSchema>;

/** The currency it is paid in, what has been paid so far, and when the rest is due. */
const paymentShape = {
  currency: z.enum(CURRENCIES).optional(),
  /** The day whose BNR rate converts it between RON and EUR; null for today's rate. The server adds the rate. */
  rate_on: z.iso.date().nullable().optional(),
  /** The same for what is left to pay: a day, "today", or null for the rate above. */
  rest_rate_on: z
    .union([z.literal("today"), z.iso.date()])
    .nullable()
    .optional(),
  /** Every payment: the list replaces the stored one. Left out, the payments stay as they are. */
  payments: z.array(paymentSchema).max(MAX_PAYMENTS).optional(),
  due_date: optionalDate,
};

/**
 * Turns a create schema's shape into an update shape: every field becomes
 * optional, and only fields present in the request body are returned.
 * Shapes passed here must not contain `.default(...)`: a default would be
 * applied to absent fields and overwrite stored values on PATCH.
 */
function updateShape<T extends z.ZodRawShape>(shape: T) {
  return Object.fromEntries(
    Object.entries(shape).map(([key, schema]) => [key, (schema as z.ZodType).optional()]),
  ) as unknown as { [K in keyof T]: z.ZodOptional<T[K]> };
}

// ---------------------------------------------------------------------------
// Guests
// ---------------------------------------------------------------------------

const childrenCount = z.number().int().min(0).max(MAX_CHILDREN);
/** One menu per child; its length is the number of children. */
const childrenMenus = z.array(z.enum(CHILD_MENU_TYPES)).max(MAX_CHILDREN);

/** A first and a last name at least: the couple needs the plus-one's full name. */
export const fullNameSchema = z
  .string()
  .trim()
  .max(120)
  .refine((value) => /^\S+(\s+\S+)+$/.test(value), "Please write the plus-one's full name (first and last name)");

export const guestPartnerCreateSchema = z.strictObject({
  name: requiredText,
  phone: optionalPhone,
  menu_type: z.enum(MENU_TYPES),
});

export const guestCreateSchema = z
  .strictObject({
    name: requiredText,
    guest_type: z.enum(GUEST_TYPES),
    guest_side: z.enum(GUEST_SIDES),
    phone: optionalPhone,
    partner_id: optionalId,
    plus_one: z.boolean().default(false),
    rsvp_status: z.enum(RSVP_STATUSES).default("pending"),
    table_id: optionalId,
    menu_type: z.enum(MENU_TYPES),
    gift_amount: optionalMoney,
    /** Left out: the couple and godparents attend, others don't. */
    attends_church: z.boolean().optional(),
    attends_city_hall: z.boolean().optional(),
    children_count: childrenCount.optional(),
    children_menus: childrenMenus.optional(),
    notes: optionalNotes,
    partner: guestPartnerCreateSchema.nullish().transform((value) => value ?? null),
  })
  .superRefine((guest, ctx) => {
    if (!guest.plus_one && guest.partner_id !== null) {
      ctx.addIssue({ code: "custom", message: "partner_id must be null when plus_one is false" });
    }
    if (isCoupleType(guest.guest_type) !== (guest.guest_side === "none")) {
      ctx.addIssue({
        code: "custom",
        message: "Bride and groom guests must use the no-side value; other guests require a side",
      });
    }
  });

export const guestUpdateSchema = z.strictObject({
  name: requiredText.nullish(),
  guest_type: z.enum(GUEST_TYPES).nullish(),
  guest_side: z.enum(GUEST_SIDES).nullish(),
  phone: phoneSchema.nullish(),
  table_id: z.number().int().positive().nullish(),
  menu_type: z.enum(MENU_TYPES).nullish(),
  gift_amount: z.number().finite().min(0).nullish(),
  attends_church: z.boolean().optional(),
  attends_city_hall: z.boolean().optional(),
  children_count: childrenCount.optional(),
  children_menus: childrenMenus.optional(),
  notes: optionalNotes.optional(),
});

/** A guest's own answer through their RSVP link. */
export const invitationResponseSchema = z.strictObject({
  /** Coming to the party at the restaurant. */
  status: z.enum(["yes", "no"]),
  /** Coming to each ceremony they are invited to; left out, it follows `status`. */
  ceremonies: z
    .strictObject({ church: z.enum(CEREMONY_ANSWERS).optional(), city_hall: z.enum(CEREMONY_ANSWERS).optional() })
    .default({}),
  /** Menu choice per guest ID on the invitation. */
  menus: z.record(z.string().regex(/^\d+$/), z.enum(MENU_TYPES)).default({}),
  /** Children coming along; left out, it stays as it was. */
  children: childrenCount.optional(),
  /** Each child's menu; its length is the number of children (then `children` may be left out). */
  children_menus: childrenMenus.optional(),
  /**
   * IDs of the people on the invitation (not a plus-one named here) who come
   * to at least one place; `status` and `ceremonies` are their answer, the
   * others answer no. Left out, everyone on the invitation comes.
   */
  coming: z.array(z.number().int().positive()).max(20).optional(),
  /**
   * The plus-one brought by the one guest who comes alone:
   * their full name and menu, or null for none. Left out, it stays as it was.
   */
  plus_one: z.strictObject({ name: fullNameSchema, menu_type: z.enum(MENU_TYPES) }).nullish(),
  /** A message for the couple; empty or null removes it, left out it stays as it was. */
  message: z
    .string()
    .trim()
    .max(MAX_RSVP_MESSAGE_LENGTH)
    .nullish()
    .transform((value) => (value === undefined ? undefined : value || null)),
});
export type InvitationResponse = z.infer<typeof invitationResponseSchema>;

export const guestPartnerAssignmentSchema = z
  .strictObject({
    partner_guest_id: optionalId,
    new_partner: guestPartnerCreateSchema.nullish().transform((value) => value ?? null),
  })
  .refine(
    (value) => (value.partner_guest_id === null) !== (value.new_partner === null),
    "Provide either an existing partner guest ID or new partner details",
  );

export const guestRsvpUpdateSchema = z.strictObject({
  status: z.enum(RSVP_STATUSES),
});

/** Who attends a ceremony: exactly these guests (the couple always does). */
export const ceremonyGuestsSchema = z.strictObject({
  ceremony: z.enum(CEREMONIES),
  guest_ids: z.array(z.number().int().positive()).max(5000),
});
export type CeremonyGuests = z.infer<typeof ceremonyGuestsSchema>;

export type GuestCreate = z.infer<typeof guestCreateSchema>;
export type GuestUpdate = z.infer<typeof guestUpdateSchema>;
export type GuestPartnerCreate = z.infer<typeof guestPartnerCreateSchema>;
export type GuestPartnerAssignment = z.infer<typeof guestPartnerAssignmentSchema>;

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

const tableSeats = z
  .number()
  .int()
  .min(MIN_TABLE_SEATS, `A table has ${MIN_TABLE_SEATS} to ${MAX_TABLE_SEATS} seats`)
  .max(MAX_TABLE_SEATS, `A table has ${MIN_TABLE_SEATS} to ${MAX_TABLE_SEATS} seats`);

const tableNumber = z
  .number()
  .int()
  .min(1, `A table number is from 1 to ${MAX_TABLE_NUMBER}`)
  .max(MAX_TABLE_NUMBER, `A table number is from 1 to ${MAX_TABLE_NUMBER}`);

export const tableCreateSchema = z
  .strictObject({
    /** Empty: the wedding party table gets 1, any other the lowest free number. */
    table_number: tableNumber.nullish(),
    name: optionalText,
    table_type: z.enum(TABLE_TYPES).default("guests"),
    capacity: tableSeats.optional(),
    notes: optionalNotes,
  })
  .transform((table) => ({ ...table, capacity: table.capacity ?? DEFAULT_TABLE_CAPACITY[table.table_type] }));

export const tableUpdateSchema = z.strictObject({
  table_number: tableNumber.nullish(),
  name: z.string().trim().nullish(),
  table_type: z.enum(TABLE_TYPES).nullish(),
  capacity: tableSeats.nullish(),
  notes: optionalNotes.optional(),
});

export type TableCreate = z.infer<typeof tableCreateSchema>;
export type TableUpdate = z.infer<typeof tableUpdateSchema>;

// ---------------------------------------------------------------------------
// Room plan (all lengths in metres)
// ---------------------------------------------------------------------------

/** The largest room the plan accepts, in metres. */
export const MAX_ROOM_SIZE = 200;
const roomSize = z.number().finite().min(3).max(MAX_ROOM_SIZE);
const planCoordinate = z.number().finite().min(0).max(MAX_ROOM_SIZE);
// 0.1 m: a thin wall.
const featureSize = z.number().finite().min(0.1).max(MAX_ROOM_SIZE);
/** Any whole angle; stored as 0-359. */
const rotation = z
  .number()
  .int()
  .min(-3600)
  .max(3600)
  .transform((value) => ((value % 360) + 360) % 360);

export const roomSizeSchema = z.strictObject({ width: roomSize, length: roomSize });

/** Puts tables on the plan: each one's centre, and optionally its turn and shape. */
export const tablePlacementSchema = z.strictObject({
  tables: z
    .array(
      z.strictObject({
        id: z.number().int().positive(),
        x: planCoordinate,
        y: planCoordinate,
        rotation: rotation.optional(),
        shape: z.enum(TABLE_SHAPES).nullish(),
      }),
    )
    .min(1)
    .max(500)
    .refine((list) => new Set(list.map((item) => item.id)).size === list.length, "Each table may appear only once"),
  /** The room's size, saved in the same change (the plan shows a suggested size until one is saved). */
  room: z.strictObject({ width: roomSize, length: roomSize }).optional(),
});

export const roomFeatureCreateSchema = z.strictObject({
  kind: z.enum(ROOM_FEATURE_KINDS),
  label: z
    .string()
    .trim()
    .max(60)
    .nullish()
    .transform((value) => value || null),
  x: planCoordinate,
  y: planCoordinate,
  width: featureSize,
  length: featureSize,
  rotation: rotation.optional(),
});

export const roomFeatureUpdateSchema = z.strictObject({
  kind: z.enum(ROOM_FEATURE_KINDS).optional(),
  label: z
    .string()
    .trim()
    .max(60)
    .nullish()
    .transform((value) => (value === undefined ? undefined : value || null)),
  x: planCoordinate.optional(),
  y: planCoordinate.optional(),
  width: featureSize.optional(),
  length: featureSize.optional(),
  rotation: rotation.optional(),
});

export type RoomSize = z.infer<typeof roomSizeSchema>;
export type TablePlacement = z.infer<typeof tablePlacementSchema>;
export type RoomFeatureCreate = z.infer<typeof roomFeatureCreateSchema>;
export type RoomFeatureUpdate = z.infer<typeof roomFeatureUpdateSchema>;

// ---------------------------------------------------------------------------
// Vendors and items
// ---------------------------------------------------------------------------

/** A web link people open from the app: only http(s), so it can't run script. */
const optionalWebLink = (error: string) =>
  z
    .url({ protocol: /^https?$/, error })
    .max(2000)
    .nullish()
    .transform((value) => value ?? null);

/** Most fees one venue can list. */
export const MAX_VENUE_FEES = 30;
const venueFeeSchema = z.strictObject({
  name: requiredText.max(120),
  amount: z.number().finite().min(0),
});
/** Stored as a JSON list in the venues.fees column; an empty list is stored as null. */
const venueFeesSchema = z
  .array(venueFeeSchema)
  .max(MAX_VENUE_FEES, `At most ${MAX_VENUE_FEES} fees per venue`)
  .nullish()
  .transform((fees) => (fees && fees.length ? JSON.stringify(fees) : null));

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

const attireShape = {
  attire_type: z.enum(ATTIRE_TYPES),
  attire_category: z.enum(ATTIRE_CATEGORIES),
  description: optionalText,
  price: optionalMoney,
  notes: optionalNotes,
  ...paymentShape,
};
export const attireCreateSchema = z.strictObject({
  ...attireShape,
  attire_category: attireShape.attire_category.default("other"),
});
export const attireUpdateSchema = z.strictObject(updateShape(attireShape));

const decorationShape = {
  /** Optional: the category names the item when it is empty (stored as ""). */
  name: z
    .string()
    .trim()
    .nullish()
    .transform((value) => value ?? ""),
  description: optionalText,
  price: optionalMoney,
  quantity: optionalCount,
  decoration_type: z.enum(DECORATION_TYPES),
  notes: optionalNotes,
  ...paymentShape,
};
export const decorationCreateSchema = z.strictObject({
  ...decorationShape,
  decoration_type: decorationShape.decoration_type.default("other"),
});
export const decorationUpdateSchema = z.strictObject(updateShape(decorationShape));

/** Menus the restaurant serves a vendor's team (band, photographers…). */
const teamMenusShape = {
  team_menus_standard: optionalCount,
  team_menus_vegetarian: optionalCount,
};

const entertainmentShape = {
  type: z.enum(ENTERTAINMENT_TYPES),
  description: optionalText,
  price: optionalMoney,
  ...teamMenusShape,
  notes: optionalNotes,
  ...paymentShape,
};
export const entertainmentCreateSchema = z.strictObject(entertainmentShape);
export const entertainmentUpdateSchema = z.strictObject(updateShape(entertainmentShape));

const photoVideoShape = {
  type: z.enum(PHOTO_VIDEO_TYPES),
  description: optionalText,
  contact_email: optionalEmail,
  contact_phone: optionalText,
  contact_website: optionalText,
  price: optionalMoney,
  ...teamMenusShape,
  notes: optionalNotes,
  ...paymentShape,
};
export const photoVideoCreateSchema = z.strictObject(photoVideoShape);
export const photoVideoUpdateSchema = z.strictObject(updateShape(photoVideoShape));

// ---------------------------------------------------------------------------
// Other expenses (anything outside the vendor categories)
// ---------------------------------------------------------------------------

const otherExpenseShape = {
  /** The category names the expense when it is empty (stored as ""); only "other" needs it. */
  name: z
    .string()
    .trim()
    .nullish()
    .transform((value) => value ?? ""),
  category: z.enum(OTHER_EXPENSE_CATEGORIES),
  description: optionalText,
  /** A page about it, such as the shop's. */
  link: optionalWebLink("The link must start with http:// or https://"),
  price: optionalMoney,
  notes: optionalNotes,
  ...paymentShape,
};

export const EXPENSE_DETAILS_NEEDED = 'Fill in the details of an expense in the "Other" category';
/** "Other" doesn't say what the money is for, so its details can't be empty. */
export const lacksExpenseDetails = (expense: { category?: unknown; name?: unknown }) =>
  expense.category === "other" && !expense.name;

export const otherExpenseCreateSchema = z
  .strictObject({ ...otherExpenseShape, category: otherExpenseShape.category.default("other") })
  .refine((expense) => !lacksExpenseDetails(expense), { path: ["name"], message: EXPENSE_DETAILS_NEEDED });
/** The service checks the details of "other": they may be stored already. */
export const otherExpenseUpdateSchema = z.strictObject(updateShape(otherExpenseShape));

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

const taskShape = {
  title: requiredText,
  due_date: optionalDate,
  done: z.boolean().transform((value) => (value ? 1 : 0) as 0 | 1),
  notes: optionalNotes,
};
export const taskCreateSchema = z.strictObject({
  ...taskShape,
  done: z
    .boolean()
    .default(false)
    .transform((value) => (value ? 1 : 0) as 0 | 1),
});
export const taskUpdateSchema = z.strictObject(updateShape(taskShape));

// ---------------------------------------------------------------------------
// Event details: replaced as a whole (PUT), so no field is left unset.
// ---------------------------------------------------------------------------

const optionalTime = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must look like 16:30")
  .nullish()
  .transform((value) => value ?? null);

/** The restaurant (venue_id) is where everyone goes; the ceremonies are optional. */
export const eventDetailsSchema = z.strictObject({
  event_date: optionalDate,
  event_time: optionalTime,
  venue_id: optionalId,
  church_venue_id: optionalId,
  church_date: optionalDate,
  church_time: optionalTime,
  city_hall_venue_id: optionalId,
  city_hall_date: optionalDate,
  city_hall_time: optionalTime,
});
export type EventDetailsInput = z.infer<typeof eventDetailsSchema>;

const pickedVenue = z.number().int().positive().nullable().optional();
/** Only the venues, each on its own: what is left out stays as it is. */
export const eventVenuesSchema = z
  .strictObject({ venue_id: pickedVenue, church_venue_id: pickedVenue, city_hall_venue_id: pickedVenue })
  .refine((picked) => Object.values(picked).some((id) => id !== undefined), "Nothing to change");
export type EventVenuesInput = z.infer<typeof eventVenuesSchema>;

export const paletteSchema = z.strictObject({ palette: z.enum(PALETTES) });

export const lookSchema = z.strictObject({ look: z.enum(LOOKS) });

export const letteringSchema = z.strictObject({ lettering: z.enum(LETTERINGS) });

export const materialSchema = z.strictObject({ material: z.enum(MATERIALS) });

/** The most the couple wants to spend in all; an amount of null takes the budget away. */
export const weddingBudgetSchema = z.strictObject({
  amount: z.number().finite().positive("The budget must be more than 0").nullable(),
  currency: z.enum(CURRENCIES),
});
export type WeddingBudget = z.infer<typeof weddingBudgetSchema>;

/** What RSVP links open with, replaced as a whole. Without a design they open the form. */
export const invitationSchema = z
  .strictObject({
    design: z.enum(INVITATION_DESIGNS).nullable(),
    names: optionalText.pipe(z.string().max(MAX_COUPLE_NAMES).nullable()),
    message: optionalText.pipe(z.string().max(MAX_INVITATION_MESSAGE).nullable()),
  })
  .refine((value) => value.design === null || value.names !== null, {
    path: ["names"],
    message: "An invitation needs the couple's names",
  });
export type InvitationInput = z.infer<typeof invitationSchema>;
