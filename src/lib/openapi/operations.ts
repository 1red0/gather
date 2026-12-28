import { z } from "zod";

import {
  accountDeletionSchema,
  emailChangeSchema,
  loginSchema,
  passwordChangeSchema,
  passwordConfirmationSchema,
  signUpSchema,
  usernameChangeSchema,
} from "@/lib/auth/schemas";
import { ATTACHMENT_TYPE_LIST } from "@/lib/domain/attachments";
import { CURRENCIES } from "@/lib/domain/currency";
import { ATTIRE_TYPES, DECORATION_TYPES, ENTERTAINMENT_TYPES, GUEST_SIDES, GUEST_TYPES, MENU_TYPES, PAID_TABLES, PHOTO_VIDEO_TYPES } from "@/lib/domain/enums";
import * as body from "@/lib/domain/schemas";

import * as answer from "./answers";

/*
 * Every operation of the API, for its OpenAPI definition (document.ts).
 * What a request takes is the schema its route reads; what it answers with is
 * described in answers.ts. tests/openapi.test.ts fails when a route has no
 * entry here, and tests/helpers.ts checks each answer the tests get.
 */

/** The error statuses an operation can answer with, besides those that come with its access, body and parameters. */
type Errors = Partial<Record<401 | 403 | 404 | 409 | 410 | 413 | 422 | 429 | 502, string>>;

export interface Operation {
  /** Its name in generated clients. */
  id: string;
  tag: string;
  summary: string;
  description?: string;
  /**
   * "public" works signed out; "account" is about the signed-in person,
   * whichever wedding is open; "wedding" is about the open wedding.
   */
  access: "public" | "account" | "wedding";
  /** Parameters in the path; those not listed here are ids. */
  params?: Record<string, z.ZodType>;
  query?: z.ZodObject;
  /** The JSON the route reads, or "file" for the bytes of one. */
  body?: z.ZodType | "file";
  /** The JSON it answers 200 with, the types of the file it sends, or a redirect. */
  answer: z.ZodType | { file: readonly string[] } | "redirect";
  errors?: Errors;
}

const TOO_MANY = "Too many attempts from this network address. Try again in a few minutes.";
const MASTER_ONLY = "Only for the master account.";
const ADMINS_ONLY = "Only for the wedding's admins.";
const EXPIRED_INVITE = "The link was already used, was cancelled or has expired.";
const NO_GOOGLE = "This server has no Google sign-in.";
const NO_RECEIPTS = "They may not do this with receipts.";

const text = z.string().min(1);
const token = { token: text };
const page = body.paginationSchema;
const changesRole = { 404: "No such account or wedding.", 409: "The wedding's owner stays its admin." };

interface Resource {
  /** "Venue", as in the names of its operations. */
  one: string;
  many: string;
  /** "a venue", as in their summaries. */
  a: string;
  plural: string;
  tag: string;
  create: z.ZodType;
  update: z.ZodType;
  answer: z.ZodType;
  types?: readonly [string, ...string[]];
  /** Said about both its create and its update. */
  description?: string;
  updateErrors?: Errors;
}

const PAYMENTS_CHANGED = { 409: "The payments were changed elsewhere meanwhile." };
const PAID = "`payments` is the whole list: left out, the payments stay as they are; keep a payment's `id` to change it. The server adds BNR's exchange rate of each day.";

/** The operations of simple-resource.ts for one resource. */
function resource(path: string, { one, many, a, plural, tag, types, description, ...schemas }: Resource): Record<string, Operation> {
  const common = { tag, access: "wedding" as const };
  const errors = { 404: `No such ${a.replace(/^an? /, "")}.` };
  return {
    [`GET ${path}`]: { ...common, id: `list${many}`, summary: `List ${plural}`, query: page, answer: z.array(schemas.answer) },
    [`POST ${path}`]: { ...common, id: `create${one}`, summary: `Add ${a}`, description, body: schemas.create, answer: schemas.answer, errors: schemas.updateErrors },
    [`GET ${path}/{id}`]: { ...common, id: `get${one}`, summary: `Get ${a}`, answer: schemas.answer, errors },
    [`PATCH ${path}/{id}`]: {
      ...common,
      id: `update${one}`,
      summary: `Change ${a}`,
      description: ["Fields left out stay as they are.", description].filter(Boolean).join(" "),
      body: schemas.update,
      answer: schemas.answer,
      errors: { ...errors, ...schemas.updateErrors },
    },
    [`DELETE ${path}/{id}`]: { ...common, id: `delete${one}`, summary: `Delete ${a}`, answer: answer.ok, errors },
    ...(types && {
      [`GET ${path}/by-type/{type}`]: { ...common, id: `list${many}ByType`, summary: `List ${plural} of one type`, params: { type: z.enum(types) }, query: page, answer: z.array(schemas.answer) },
    }),
  };
}

/** The colours, look, lettering and material: each is read and replaced alone. */
function appearance(name: "palette" | "look" | "lettering" | "material", schema: z.ZodType, what: string): Record<string, Operation> {
  const common = { tag: "Appearance", access: "wedding" as const };
  const suffix = name[0].toUpperCase() + name.slice(1);
  return {
    [`GET /api/v1/${name}`]: { ...common, id: `get${suffix}`, summary: `Get ${what}`, answer: answer.wearing[name].read },
    [`PUT /api/v1/${name}`]: { ...common, id: `set${suffix}`, summary: `Change ${what}`, body: schema, answer: answer.wearing[name].saved },
  };
}

const guests = z.array(answer.guest);
const tables = z.array(answer.table);
const noGuest = { 404: "No such guest." };
const noTable = { 404: "No such table." };

/** Keyed by method and path, as in the OpenAPI definition. */
export const OPERATIONS: Record<string, Operation> = {
  // Sign-in -----------------------------------------------------------------
  "POST /api/auth/login": {
    id: "signIn",
    tag: "Sign-in",
    summary: "Sign in with a username and password",
    description: "Sets the session cookie. With `link_google: true` it also links the Google account that has just signed in and isn't linked to anyone.",
    access: "public",
    body: loginSchema,
    answer: answer.signedIn,
    errors: {
      401: "The username or the password is wrong.",
      403: "The account is blocked, or its temporary password has expired.",
      404: NO_GOOGLE,
      409: "Google can't be linked: the password is a temporary one, or one of the accounts is linked already.",
      410: "Google sign-in was too long ago to link the account.",
      429: "Too many failed attempts for this account or from this network address.",
    },
  },
  "POST /api/auth/logout": { id: "signOut", tag: "Sign-in", summary: "Sign out", description: "Works also when the session has already ended.", access: "public", answer: answer.ok },
  "GET /api/auth/me": { id: "getMe", tag: "Sign-in", summary: "Get the signed-in person and what they may do in the open wedding", access: "account", answer: answer.me },
  "POST /api/auth/sign-up": {
    id: "signUp",
    tag: "Sign-in",
    summary: "Make an account and sign in to it",
    description: "The account is in no wedding yet. The username has 3-64 letters, digits, dots, dashes or underscores, and the password 10-256 characters.",
    access: "public",
    body: signUpSchema,
    answer: answer.signedUp,
    errors: { 409: "The username or the email has an account.", 429: TOO_MANY },
  },
  "GET /api/auth/google": {
    id: "startGoogleSignIn",
    tag: "Google",
    summary: "Send the browser to Google to sign in",
    description: "To open in a browser, not to call.",
    access: "public",
    query: z.object({ next: z.string().optional().describe("The page of the app to go to afterwards.") }),
    answer: "redirect",
  },
  "GET /api/auth/google/callback": {
    id: "finishGoogleSignIn",
    tag: "Google",
    summary: "Where Google sends the browser back",
    description: "Every outcome is a redirect to a page of the app; what went wrong goes along as `?google=`.",
    access: "public",
    query: z.object({ code: z.string().optional(), state: z.string().optional(), error: z.string().optional() }),
    answer: "redirect",
  },
  "GET /api/auth/google/sign-up": {
    id: "getNewGoogleAccount",
    tag: "Google",
    summary: "Get the Google account that is waiting for an account here",
    access: "public",
    answer: answer.newGoogleAccount,
    errors: { 404: NO_GOOGLE, 410: "There is none, or it waited too long." },
  },
  "POST /api/auth/google/sign-up": {
    id: "signUpWithGoogle",
    tag: "Google",
    summary: "Make an account for that Google account and sign in to it",
    access: "public",
    body: usernameChangeSchema,
    answer: answer.signedUpWithGoogle,
    errors: { 404: NO_GOOGLE, 409: "The username or the email has an account.", 410: "No Google account is waiting, or it waited too long.", 429: TOO_MANY },
  },
  "GET /api/auth/google/link": { id: "getSignInMethods", tag: "Google", summary: "Get how the signed-in person can sign in", access: "account", answer: answer.googleLink },
  "POST /api/auth/google/link": {
    id: "startGoogleLink",
    tag: "Google",
    summary: "Start linking a Google account",
    access: "account",
    body: passwordConfirmationSchema,
    answer: answer.googleAddress,
    errors: { 404: NO_GOOGLE, 429: "Too many wrong passwords." },
  },
  "DELETE /api/auth/google/link": { id: "unlinkGoogle", tag: "Google", summary: "Unlink the Google account", access: "account", answer: answer.ok, errors: { 409: "The account has no password to sign in with." } },
  "POST /api/auth/google/confirm": {
    id: "startGoogleConfirmation",
    tag: "Google",
    summary: "Start confirming with Google that it's them",
    description: "For someone without a password, before they choose one or delete their account.",
    access: "account",
    answer: answer.googleAddress,
    errors: { 404: NO_GOOGLE },
  },

  // The signed-in person's own account ---------------------------------------
  "PUT /api/auth/password": {
    id: "changeOwnPassword",
    tag: "Own account",
    summary: "Change your own password",
    description: "Signs your other devices out. `current_password` isn't needed to replace a temporary password; an account without a password confirms with Google first.",
    access: "account",
    body: passwordChangeSchema,
    answer: answer.ok,
    errors: { 409: "The account has no password: confirm with Google first.", 429: "Too many wrong passwords." },
  },
  "PUT /api/auth/username": {
    id: "changeOwnUsername",
    tag: "Own account",
    summary: "Change your own username",
    access: "account",
    body: usernameChangeSchema,
    answer: answer.username,
    errors: { 409: "The username is taken.", 429: TOO_MANY },
  },
  "PUT /api/auth/email": {
    id: "changeOwnEmail",
    tag: "Own account",
    summary: "Change your own email",
    access: "account",
    body: emailChangeSchema,
    answer: answer.email,
    errors: { 409: "Another account has this email, or it is that of the linked Google account.", 429: TOO_MANY },
  },
  "GET /api/auth/account": { id: "getOwnAccount", tag: "Own account", summary: "Get what deleting your account would take along", access: "account", answer: answer.ownAccount },
  "DELETE /api/auth/account": {
    id: "deleteOwnAccount",
    tag: "Own account",
    summary: "Delete your own account",
    description: "For good, with the weddings in `delete_weddings`: at least all those that can't stay without you.",
    access: "account",
    body: accountDeletionSchema,
    answer: answer.ok,
    errors: { 409: "It is the master account, the weddings have changed meanwhile, or it has to be confirmed with Google first.", 429: "Too many wrong passwords.", 502: "The files of a wedding could not be deleted. Nothing was." },
  },

  // Weddings ----------------------------------------------------------------
  "GET /api/v1/weddings": { id: "listWeddings", tag: "Weddings", summary: "List your weddings", description: "All of them for the master account.", access: "account", answer: z.array(answer.wedding) },
  "POST /api/v1/weddings": {
    id: "createWedding",
    tag: "Weddings",
    summary: "Make a wedding and open it",
    access: "account",
    body: body.weddingCreateSchema,
    answer: answer.openedWedding,
    errors: { 409: "You own as many weddings as you may." },
  },
  "GET /api/v1/weddings/limit": { id: "getOwnWeddingLimit", tag: "Weddings", summary: "Get how many weddings you may own", access: "account", answer: answer.ownLimit },
  "PATCH /api/v1/weddings/{id}": { id: "renameWedding", tag: "Weddings", summary: "Rename a wedding", access: "account", body: body.weddingNameSchema, answer: answer.wedding, errors: { 403: ADMINS_ONLY, 404: "No such wedding." } },
  "DELETE /api/v1/weddings/{id}": {
    id: "deleteWedding",
    tag: "Weddings",
    summary: "Delete a wedding",
    description: "For good, with its plan, history and files. The body repeats its name.",
    access: "account",
    body: body.weddingNameSchema,
    answer: answer.ok,
    errors: { 403: "Only for the wedding's owner.", 404: "No such wedding.", 502: "Its files could not be deleted. Nothing was." },
  },
  "POST /api/v1/weddings/{id}/open": { id: "openWedding", tag: "Weddings", summary: "Open a wedding in this session", access: "account", answer: answer.openedWedding, errors: { 404: "No such wedding." } },
  "POST /api/v1/weddings/{id}/leave": {
    id: "leaveWedding",
    tag: "Weddings",
    summary: "Leave a wedding",
    access: "account",
    answer: answer.ok,
    errors: { 404: "No such wedding.", 409: "You own it, are its only admin or aren't a member." },
  },
  "PUT /api/v1/weddings/{id}/storage": {
    id: "setWeddingStorage",
    tag: "Storage",
    summary: "Change how much a wedding's receipts may take",
    access: "account",
    body: body.storageLimitSchema,
    answer: answer.storageOverview,
    errors: { 403: MASTER_ONLY, 404: "No such wedding." },
  },

  // Members and invites -------------------------------------------------------
  "GET /api/v1/members": { id: "listMembers", tag: "Members", summary: "List the wedding's members", access: "wedding", answer: z.array(answer.member), errors: { 403: ADMINS_ONLY } },
  "POST /api/v1/members": {
    id: "addMember",
    tag: "Members",
    summary: "Add someone by username",
    description: "Makes an account with a temporary password. For a username that has an account, `existing_account: true` confirms it is the person meant.",
    access: "wedding",
    body: body.memberCreateSchema,
    answer: answer.addedMember,
    errors: { 403: MASTER_ONLY, 404: "`existing_account` is true but there is no such account.", 409: "The username has an account, or is a member already." },
  },
  "PATCH /api/v1/members/{id}": {
    id: "updateMember",
    tag: "Members",
    summary: "Change what a member may do",
    access: "wedding",
    body: body.memberUpdateSchema,
    answer: answer.member,
    errors: { 403: ADMINS_ONLY, 404: "No such member.", 409: "It is your own access, or the owner's." },
  },
  "DELETE /api/v1/members/{id}": { id: "removeMember", tag: "Members", summary: "Take someone out of the wedding", access: "wedding", answer: answer.ok, errors: { 403: ADMINS_ONLY, 404: "No such member.", 409: "It is yourself, or the owner." } },
  "POST /api/v1/members/{id}/password": {
    id: "resetMemberPassword",
    tag: "Members",
    summary: "Give a member a new temporary password",
    access: "wedding",
    answer: answer.memberPassword,
    errors: { 403: MASTER_ONLY, 404: "No such member.", 409: "It is your own password." },
  },
  "POST /api/v1/members/{id}/owner": {
    id: "handOverWedding",
    tag: "Members",
    summary: "Hand the wedding over to a member",
    access: "wedding",
    answer: z.array(answer.member),
    errors: { 403: "Only for the wedding's owner.", 404: "No such member.", 409: "They own as many weddings as they may, still have a temporary password, or it is yourself." },
  },
  "GET /api/v1/invites": { id: "listInvites", tag: "Members", summary: "List the invite links nobody used yet", access: "wedding", answer: z.array(answer.invite), errors: { 403: ADMINS_ONLY } },
  "POST /api/v1/invites": { id: "createInvite", tag: "Members", summary: "Make an invite link", description: "It lets one person into the wedding, once, within 7 days.", access: "wedding", body: body.inviteCreateSchema, answer: answer.newInvite, errors: { 403: ADMINS_ONLY } },
  "DELETE /api/v1/invites/{id}": { id: "cancelInvite", tag: "Members", summary: "Cancel an invite link", access: "wedding", answer: answer.ok, errors: { 403: ADMINS_ONLY, 404: "It was already used or cancelled." } },
  "GET /api/invite/{token}": { id: "getInvite", tag: "Members", summary: "Get what an invite link is for", access: "public", params: token, answer: answer.invitePreview, errors: { 404: EXPIRED_INVITE, 429: TOO_MANY } },
  "POST /api/invite/{token}": {
    id: "acceptInvite",
    tag: "Members",
    summary: "Join a wedding through an invite link",
    description: "Uses the link up and opens the wedding.",
    access: "account",
    params: token,
    answer: answer.openedWedding,
    errors: { 404: EXPIRED_INVITE, 409: "You can open this wedding already.", 429: TOO_MANY },
  },

  // The master account --------------------------------------------------------
  "GET /api/v1/accounts": { id: "listAccounts", tag: "Accounts", summary: "List every account", access: "account", answer: z.array(answer.account), errors: { 403: MASTER_ONLY } },
  "POST /api/v1/accounts": { id: "createAccount", tag: "Accounts", summary: "Make an account in no wedding yet", access: "account", body: body.accountCreateSchema, answer: answer.accountPassword, errors: { 403: MASTER_ONLY, 409: "The username has an account." } },
  "PATCH /api/v1/accounts/{id}": {
    id: "updateAccount",
    tag: "Accounts",
    summary: "Change an account's email or limit of weddings, or block it",
    description: "One of them at a time.",
    access: "account",
    body: body.accountUpdateSchema,
    answer: answer.account,
    errors: { 403: MASTER_ONLY, 404: "No such account.", 409: "Another account has the email, Google is linked, or it is the master account." },
  },
  "DELETE /api/v1/accounts/{id}": { id: "deleteAccount", tag: "Accounts", summary: "Delete an account", description: "Its weddings stay.", access: "account", answer: answer.ok, errors: { 403: MASTER_ONLY, 404: "No such account.", 409: "It is your own account." } },
  "POST /api/v1/accounts/{id}/password": {
    id: "resetAccountPassword",
    tag: "Accounts",
    summary: "Give an account a new temporary password",
    description: "Signs them out everywhere and unlinks their Google account.",
    access: "account",
    answer: answer.accountPassword,
    errors: { 403: MASTER_ONLY, 404: "No such account.", 409: "It is your own password." },
  },
  "PUT /api/v1/accounts/{id}/weddings/{weddingId}": {
    id: "giveAccess",
    tag: "Accounts",
    summary: "Let an account into a wedding, or change its role there",
    access: "account",
    body: body.accountAccessSchema,
    answer: answer.account,
    errors: { 403: MASTER_ONLY, ...changesRole },
  },
  "DELETE /api/v1/accounts/{id}/weddings/{weddingId}": { id: "takeAccess", tag: "Accounts", summary: "Take an account out of a wedding", access: "account", answer: answer.account, errors: { 403: MASTER_ONLY, ...changesRole } },
  "GET /api/v1/accounts/limit": { id: "getUsualWeddingLimit", tag: "Accounts", summary: "Get how many weddings an account may usually own", access: "account", answer: answer.usualLimit, errors: { 403: MASTER_ONLY } },
  "PUT /api/v1/accounts/limit": { id: "setUsualWeddingLimit", tag: "Accounts", summary: "Change how many weddings an account may usually own", access: "account", body: body.weddingLimitSchema, answer: answer.usualLimit, errors: { 403: MASTER_ONLY } },
  "GET /api/v1/contact": { id: "getContact", tag: "Accounts", summary: "Get who the privacy notice names", access: "account", answer: answer.contact, errors: { 403: MASTER_ONLY } },
  "PUT /api/v1/contact": { id: "setContact", tag: "Accounts", summary: "Change who the privacy notice names", access: "account", body: body.contactSchema, answer: answer.contact, errors: { 403: MASTER_ONLY } },
  "GET /api/v1/storage/overview": { id: "getStorageOverview", tag: "Storage", summary: "Get the space of every wedding's receipts", access: "account", answer: answer.storageOverview, errors: { 403: MASTER_ONLY } },
  "PUT /api/v1/storage/overview": {
    id: "setStorageTotal",
    tag: "Storage",
    summary: "Change how much all the receipts may take together",
    access: "account",
    body: body.storageTotalSchema,
    answer: answer.storageOverview,
    errors: { 403: MASTER_ONLY },
  },
  "GET /api/v1/storage": { id: "getStorage", tag: "Storage", summary: "Get the space the wedding's receipts take", access: "wedding", answer: answer.weddingStorage, errors: { 403: ADMINS_ONLY } },

  // Guests --------------------------------------------------------------------
  "GET /api/v1/guests": { id: "listGuests", tag: "Guests", summary: "List guests", access: "wedding", query: page, answer: guests },
  "POST /api/v1/guests": {
    id: "createGuest",
    tag: "Guests",
    summary: "Add a guest",
    description: "With `plus_one: true`, `partner` describes the plus-one, who is added too. The bride and groom are added as a pair, once the wedding party table exists.",
    access: "wedding",
    body: body.guestCreateSchema,
    answer: answer.guest,
    errors: { 409: "The table is full or missing, or there is a bride or groom already." },
  },
  "GET /api/v1/guests/{id}": { id: "getGuest", tag: "Guests", summary: "Get a guest", access: "wedding", answer: answer.guest, errors: noGuest },
  "PATCH /api/v1/guests/{id}": {
    id: "updateGuest",
    tag: "Guests",
    summary: "Change a guest",
    description: "Fields left out stay as they are. Only `phone`, `table_id`, `gift_amount` and `notes` can be emptied with null.",
    access: "wedding",
    body: body.guestUpdateSchema,
    answer: answer.guest,
    errors: { ...noGuest, 409: "The table is full, or the couple would come apart." },
  },
  "DELETE /api/v1/guests/{id}": { id: "deleteGuest", tag: "Guests", summary: "Delete a guest and their plus-one", description: "For good: they are erased from the history too.", access: "wedding", answer: answer.ok, errors: noGuest },
  "PATCH /api/v1/guests/{id}/partner": {
    id: "setGuestPartner",
    tag: "Guests",
    summary: "Give a guest a plus-one",
    description: "Either another guest (`partner_guest_id`) or someone new (`new_partner`).",
    access: "wedding",
    body: body.guestPartnerAssignmentSchema,
    answer: answer.guest,
    errors: { ...noGuest, 409: "One of them is paired already, or the table is full." },
  },
  "DELETE /api/v1/guests/{id}/partner": { id: "removeGuestPartner", tag: "Guests", summary: "Unlink a guest from their plus-one", description: "Both stay on the list.", access: "wedding", answer: answer.ok, errors: { 404: "No such guest.", 409: "The bride and groom stay paired." } },
  "PATCH /api/v1/guests/{id}/rsvp": { id: "setGuestRsvp", tag: "Guests", summary: "Set a guest's answer", access: "wedding", body: body.guestRsvpUpdateSchema, answer: answer.guest, errors: noGuest },
  "POST /api/v1/guests/{id}/rsvp-link": { id: "getGuestRsvpLink", tag: "RSVP", summary: "Get a guest's RSVP link, made on first use", access: "wedding", answer: answer.rsvpToken, errors: noGuest },
  "GET /api/v1/guests/by-name/{name}": { id: "searchGuests", tag: "Guests", summary: "List guests whose name contains a text", access: "wedding", params: { name: text }, answer: guests },
  "GET /api/v1/guests/by-exact-name/{name}": { id: "getGuestByName", tag: "Guests", summary: "Get the guest with exactly this name", access: "wedding", params: { name: text }, answer: answer.guest, errors: noGuest },
  "GET /api/v1/guests/by-type/{type}": { id: "listGuestsByType", tag: "Guests", summary: "List guests of one type", access: "wedding", params: { type: z.enum(GUEST_TYPES) }, query: page, answer: guests },
  "GET /api/v1/guests/by-side/{side}": { id: "listGuestsBySide", tag: "Guests", summary: "List guests of one side", access: "wedding", params: { side: z.enum(GUEST_SIDES) }, query: page, answer: guests },
  "GET /api/v1/guests/by-menu-type/{menuType}": { id: "listGuestsByMenu", tag: "Guests", summary: "List guests with one menu", access: "wedding", params: { menuType: z.enum(MENU_TYPES) }, query: page, answer: guests },
  "GET /api/rsvp/{token}": { id: "getInvitation", tag: "RSVP", summary: "Get the invitation behind an RSVP link", access: "public", params: token, answer: answer.rsvpInvitation, errors: { 404: "The link isn't valid.", 429: TOO_MANY } },
  "POST /api/rsvp/{token}": {
    id: "answerInvitation",
    tag: "RSVP",
    summary: "Answer an invitation",
    description:
      "`status` is for the party and `ceremonies` for the church and City Hall. `menus` is keyed by guest id. `coming` has the ids of those who come, and the others answer no; left out, everyone comes. `plus_one` is for one person who comes alone. Of `children`, `children_menus`, `plus_one` and `message`, what is left out stays as it was.",
    access: "public",
    params: token,
    body: body.invitationResponseSchema,
    answer: answer.rsvpInvitation,
    errors: { 404: "The link isn't valid.", 409: "It is too late to answer.", 429: TOO_MANY },
  },

  // Tables and the room plan ----------------------------------------------------
  "GET /api/v1/tables": { id: "listTables", tag: "Tables", summary: "List tables", access: "wedding", query: page, answer: tables },
  "POST /api/v1/tables": {
    id: "createTable",
    tag: "Tables",
    summary: "Add a table",
    description: "Without a `table_number` it gets the lowest free one. The wedding party table is always number 1, and seats the couple and godparents.",
    access: "wedding",
    body: body.tableCreateSchema,
    answer: answer.table,
    errors: { 409: "The number is taken, there is one of this type already, or the couple and godparents don't fit." },
  },
  "GET /api/v1/tables/{id}": { id: "getTable", tag: "Tables", summary: "Get a table", access: "wedding", answer: answer.table, errors: noTable },
  "PATCH /api/v1/tables/{id}": {
    id: "updateTable",
    tag: "Tables",
    summary: "Change a table",
    description: "Fields left out stay as they are.",
    access: "wedding",
    body: body.tableUpdateSchema,
    answer: answer.table,
    errors: { ...noTable, 409: "Its guests don't fit, the number is taken, or it can't have this type." },
  },
  "DELETE /api/v1/tables/{id}": { id: "deleteTable", tag: "Tables", summary: "Delete a table", description: "Its guests are left without one.", access: "wedding", answer: answer.ok, errors: noTable },
  "GET /api/v1/tables/available": { id: "listAvailableTables", tag: "Tables", summary: "List tables with a free seat", access: "wedding", query: page, answer: tables },
  "GET /api/v1/tables/available/{id}": { id: "isTableAvailable", tag: "Tables", summary: "Get whether a table has a free seat", access: "wedding", answer: z.boolean(), errors: noTable },
  "GET /api/v1/tables/occupancy/{id}": { id: "getTableOccupancy", tag: "Tables", summary: "Get how many seats of a table are taken", access: "wedding", answer: z.int(), errors: noTable },
  "GET /api/v1/tables/guests/{id}": { id: "listTableGuests", tag: "Tables", summary: "List the guests at a table", access: "wedding", query: page, answer: guests, errors: noTable },
  "GET /api/v1/room": { id: "getRoom", tag: "Room plan", summary: "Get the room and the things in it", description: "The tables, with their places, come from `/api/v1/tables`.", access: "wedding", answer: answer.roomPlan },
  "PUT /api/v1/room": { id: "setRoomSize", tag: "Room plan", summary: "Change the room's size", access: "wedding", body: body.roomSizeSchema, answer: answer.savedRoomPlan },
  "PUT /api/v1/room/tables": {
    id: "placeTables",
    tag: "Room plan",
    summary: "Move, turn or reshape tables on the plan",
    description: "Positions are the tables' centres, in metres from the room's top-left corner. Tables that no longer exist are left out.",
    access: "wedding",
    body: body.tablePlacementSchema,
    answer: answer.placedTables,
    errors: { 404: "None of the tables exists any more." },
  },
  "DELETE /api/v1/room/tables": { id: "clearTablePlaces", tag: "Room plan", summary: "Take every table off the plan", access: "wedding", answer: answer.okWithChange },
  "POST /api/v1/room/features": { id: "createRoomFeature", tag: "Room plan", summary: "Add something to the room", access: "wedding", body: body.roomFeatureCreateSchema, answer: answer.savedRoomFeature, errors: { 409: "The plan holds as many things as it can." } },
  "PATCH /api/v1/room/features/{id}": { id: "updateRoomFeature", tag: "Room plan", summary: "Change something in the room", access: "wedding", body: body.roomFeatureUpdateSchema, answer: answer.savedRoomFeature, errors: { 404: "No such thing in the room." } },
  "DELETE /api/v1/room/features/{id}": { id: "deleteRoomFeature", tag: "Room plan", summary: "Remove something from the room", access: "wedding", answer: answer.okWithChange, errors: { 404: "No such thing in the room." } },

  // Venues, vendors, expenses and tasks -------------------------------------------
  ...resource("/api/v1/venues", {
    one: "Venue", many: "Venues", a: "a venue", plural: "venues", tag: "Venues", create: body.venueCreateSchema, update: body.venueUpdateSchema, answer: answer.venue, description: PAID,
    updateErrors: { 409: "The payments were changed elsewhere meanwhile, or the event uses this venue, so its type stays." },
  }),
  ...resource("/api/v1/attires", { one: "Attire", many: "Attires", a: "an attire item", plural: "attire items", tag: "Attire", create: body.attireCreateSchema, update: body.attireUpdateSchema, answer: answer.attire, types: ATTIRE_TYPES, description: PAID, updateErrors: PAYMENTS_CHANGED }),
  ...resource("/api/v1/decorations", { one: "Decoration", many: "Decorations", a: "a decoration", plural: "decorations", tag: "Decor", create: body.decorationCreateSchema, update: body.decorationUpdateSchema, answer: answer.decoration, types: DECORATION_TYPES, description: PAID, updateErrors: PAYMENTS_CHANGED }),
  ...resource("/api/v1/entertainments", { one: "Entertainment", many: "Entertainments", a: "an entertainment service", plural: "entertainment services", tag: "Entertainment", create: body.entertainmentCreateSchema, update: body.entertainmentUpdateSchema, answer: answer.entertainment, types: ENTERTAINMENT_TYPES, description: PAID, updateErrors: PAYMENTS_CHANGED }),
  ...resource("/api/v1/photo-videos", { one: "PhotoVideo", many: "PhotoVideos", a: "a photo or video service", plural: "photo and video services", tag: "Photo and video", create: body.photoVideoCreateSchema, update: body.photoVideoUpdateSchema, answer: answer.photoVideo, types: PHOTO_VIDEO_TYPES, description: PAID, updateErrors: PAYMENTS_CHANGED }),
  ...resource("/api/v1/other-expenses", { one: "OtherExpense", many: "OtherExpenses", a: "an expense", plural: "other expenses", tag: "Other expenses", create: body.otherExpenseCreateSchema, update: body.otherExpenseUpdateSchema, answer: answer.otherExpense, description: PAID, updateErrors: PAYMENTS_CHANGED }),
  ...resource("/api/v1/tasks", { one: "Task", many: "Tasks", a: "a task", plural: "tasks", tag: "Tasks", create: body.taskCreateSchema, update: body.taskUpdateSchema, answer: answer.task }),

  // Receipts --------------------------------------------------------------------
  "GET /api/v1/attachments": {
    id: "listAttachments",
    tag: "Receipts",
    summary: "List receipts, contracts and photos",
    description: "All of them, or those of one expense with both `item_table` and `item_id`.",
    access: "wedding",
    query: z.object({ item_table: z.enum(PAID_TABLES).optional(), item_id: z.int().min(0).optional() }),
    answer: z.array(answer.attachment),
    errors: { 403: NO_RECEIPTS },
  },
  "POST /api/v1/attachments": {
    id: "startUpload",
    tag: "Receipts",
    summary: "Start uploading a file",
    description: "`PUT` the file to the `upload_url` of the answer, then complete it. Until then it isn't attached.",
    access: "wedding",
    body: body.attachmentSchema,
    answer: answer.startedUpload,
    errors: { 403: NO_RECEIPTS, 404: "No such expense or payment.", 409: "The storage is full." },
  },
  "DELETE /api/v1/attachments/{id}": {
    id: "deleteAttachment",
    tag: "Receipts",
    summary: "Remove a file",
    description: "It can be brought back for 30 days, unless `permanently` is true.",
    access: "wedding",
    query: z.object({ permanently: z.boolean().optional() }),
    answer: answer.okWithChange,
    errors: { 403: NO_RECEIPTS, 404: "No such file.", 502: "The storage didn't delete the file." },
  },
  "POST /api/v1/attachments/{id}/complete": { id: "completeUpload", tag: "Receipts", summary: "Attach an uploaded file", access: "wedding", answer: answer.attachment, errors: { 403: NO_RECEIPTS, 404: "No such file.", 409: "The file did not arrive." } },
  "GET /api/v1/attachments/{id}/content": { id: "getAttachmentContent", tag: "Receipts", summary: "Download a file", access: "wedding", answer: { file: ATTACHMENT_TYPE_LIST }, errors: { 403: NO_RECEIPTS, 404: "No such file." } },
  "PUT /api/v1/attachments/{id}/content": {
    id: "putAttachmentContent",
    tag: "Receipts",
    summary: "Send the file of a started upload",
    description: "Only on a server without a file store of its own; use the `upload_url` you were given.",
    access: "wedding",
    body: "file",
    answer: answer.ok,
    errors: { 403: NO_RECEIPTS, 404: "No upload is waiting for this file.", 413: "The file is larger than 8 MB." },
  },

  // The event ---------------------------------------------------------------------
  "GET /api/v1/event": { id: "getEvent", tag: "Event", summary: "Get when and where the wedding is", access: "wedding", answer: answer.eventDetails },
  "PUT /api/v1/event": { id: "setEvent", tag: "Event", summary: "Change when and where the wedding is", description: "Replaces everything: what is left out is emptied. The places come from the venues.", access: "wedding", body: body.eventDetailsSchema, answer: answer.eventDetails },
  "PUT /api/v1/event/ceremony-guests": { id: "setCeremonyGuests", tag: "Event", summary: "Set exactly who is invited to a ceremony", description: "Answers with those guests. The couple always is.", access: "wedding", body: body.ceremonyGuestsSchema, answer: guests },
  "GET /api/v1/invitation": { id: "getInvitationSettings", tag: "RSVP", summary: "Get the invitation RSVP links open with", access: "wedding", answer: answer.invitationSettings },
  "PUT /api/v1/invitation": { id: "setInvitationSettings", tag: "RSVP", summary: "Change the invitation RSVP links open with", description: "Replaces all of it. `names` is needed with a `design`.", access: "wedding", body: body.invitationSchema, answer: answer.savedInvitation },
  ...appearance("palette", body.paletteSchema, "the wedding's colours"),
  ...appearance("look", body.lookSchema, "how the app is decorated"),
  ...appearance("lettering", body.letteringSchema, "how much of the app is in calligraphic letters"),
  ...appearance("material", body.materialSchema, "what pages and cards look made of"),

  // Everything at once ----------------------------------------------------------------
  "GET /api/v1/overview": { id: "getOverview", tag: "Overview and exports", summary: "Get every planning list at once", access: "wedding", answer: answer.overview },
  "GET /api/v1/exchange-rate": {
    id: "getExchangeRate",
    tag: "Overview and exports",
    summary: "Get the RON to EUR exchange rate",
    description: "Today's, or BNR's for a `date`: null when that one can't be had.",
    access: "wedding",
    query: z.object({ date: z.iso.date().optional() }),
    answer: answer.exchangeRate.nullable(),
  },
  "GET /api/v1/export/guests": { id: "exportGuests", tag: "Overview and exports", summary: "Download the guest list", access: "wedding", query: z.object({ currency: z.enum(CURRENCIES).default("RON").describe("For the gifts.") }), answer: { file: ["text/csv"] } },
  "GET /api/v1/export/seating": { id: "exportSeating", tag: "Overview and exports", summary: "Download the seating plan", access: "wedding", answer: { file: ["text/csv"] } },
  "GET /api/v1/export/children": { id: "exportChildren", tag: "Overview and exports", summary: "Download the list of children", access: "wedding", answer: { file: ["text/csv"] } },
  "GET /api/v1/history": { id: "listHistory", tag: "History", summary: "List changes, newest first", access: "wedding", query: page, answer: z.array(answer.historyEntry) },
  "POST /api/v1/history/{id}/undo": {
    id: "undoChange",
    tag: "History",
    summary: "Undo a change",
    access: "wedding",
    answer: answer.historyEntry,
    errors: { 403: NO_RECEIPTS, 404: "No such change.", 409: "It was undone already, or what it changed was changed or erased since." },
  },
  "GET /api/health": { id: "getHealth", tag: "Health", summary: "Check that the app and its database answer", access: "public", answer: answer.health },
};

/** Routes left out of the definition on purpose. */
export const UNDOCUMENTED = [
  // What the app's own pages report to the monitoring; refused from anywhere else.
  "POST /api/monitoring",
];
