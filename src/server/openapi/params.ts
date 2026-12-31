import { z } from "zod";

import { CURRENCIES } from "../../shared/domain/currency";
import {
  ATTIRE_TYPES,
  DECORATION_TYPES,
  ENTERTAINMENT_TYPES,
  GUEST_SIDES,
  GUEST_TYPES,
  INVITATION_PLACES,
  MENU_TYPES,
  PAID_TABLES,
  PHOTO_VIDEO_TYPES,
} from "../../shared/domain/enums";
import { paginationSchema } from "../../shared/domain/schemas/fields";
import { SAVE_HEADER, WEDDING_HEADER } from "../../shared/domain/weddings";
import { LANGS } from "../../shared/i18n";

/*
 * The parameters in the addresses of the API, for its OpenAPI definition: the
 * comments of the routes name them. Nothing in the app reads these. Imports
 * here are relative, as the generator doesn't know the `@/` alias.
 */

const id = z.int().min(0);
const text = z.string().min(1);

export const idParams = z.object({ id });
export const accountWeddingParams = z.object({ id, weddingId: id });
export const tokenParams = z.object({ token: text.describe("The last part of the link.") });
export const guestNameParams = z.object({ name: text });
export const guestTypeParams = z.object({ type: z.enum(GUEST_TYPES) });
export const guestSideParams = z.object({ side: z.enum(GUEST_SIDES) });
export const guestMenuParams = z.object({ menuType: z.enum(MENU_TYPES) });
export const attireTypeParams = z.object({ type: z.enum(ATTIRE_TYPES) });
export const decorationTypeParams = z.object({ type: z.enum(DECORATION_TYPES) });
export const entertainmentTypeParams = z.object({ type: z.enum(ENTERTAINMENT_TYPES) });
export const photoVideoTypeParams = z.object({ type: z.enum(PHOTO_VIDEO_TYPES) });

export const googleSignInQuery = z.object({
  next: z.string().optional().describe("The page of the app to go to afterwards."),
});
export const googleCallbackQuery = z.object({
  code: z.string().optional(),
  state: z.string().optional(),
  error: z.string().optional(),
});
export const attachmentsQuery = z.object({ item_table: z.enum(PAID_TABLES).optional(), item_id: id.optional() });
export const fileQuery = z.object({
  wedding: id.optional().describe("The same as the X-Wedding header, for a link that opens the file."),
});
export const deletionQuery = z.object({ permanently: z.boolean().optional() });
export const guestDeletionQuery = z.object({ keep_plus_one: z.boolean().optional() });
export const rateQuery = z.object({ date: z.iso.date().optional() });
const fileLanguage = z
  .enum(LANGS)
  .default("en")
  .describe("The file's language; a Romanian one has ; between its cells and a decimal comma.");
export const exportQuery = z.object({ lang: fileLanguage });
export const placeCalendarQuery = z.object({
  place: z.enum(INVITATION_PLACES).default("restaurant"),
  lang: z.enum(LANGS).default("en").describe("The language of the title."),
});
export const calendarQuery = z.object({
  lang: z.enum(LANGS).default("en").describe("The language of the titles."),
});
export const guestExportQuery = z.object({
  currency: z.enum(CURRENCIES).default("RON").describe("For the gifts."),
  lang: fileLanguage,
});

export const historyQuery = paginationSchema.extend({
  q: z.string().max(100).optional().describe("Words of a name: of a guest, a table, a vendor or whatever was changed."),
  actor: z.string().max(100).optional().describe("Who made the change, as `GET /history/people` lists them."),
  about: z
    .enum(["guests", "answers", "tables", "money", "tasks", "event"])
    .optional()
    .describe("`answers` are the guests' own, through their RSVP links; `guests` is everything else about them."),
  guest: id.optional().describe("Only what touched this guest."),
});

export const openWeddingHeader = z.object({
  [WEDDING_HEADER]: z
    .int()
    .optional()
    .describe(
      "The id of the wedding the request is meant for: one of those the account can open, or it is refused with 403. Without it, the one that was opened last.",
    ),
});

export const newRecordHeaders = openWeddingHeader.extend({
  [SAVE_HEADER]: z
    .string()
    .optional()
    .describe(
      "A random id of 16-64 letters, digits or dashes, the same when this is sent again after a lost answer. What was added the first time isn't added twice: it is refused with 409 and the code savedBefore, whose value is its id.",
    ),
});
