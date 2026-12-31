import { z } from "zod";

import type { Invitation as InvitePreview, Invite, NewInvite } from "../../../shared/domain/invites";
import type { AddedMember, Member, MemberPassword } from "../../../shared/domain/members";
import type { StorageOverview, WeddingStorage } from "../../../shared/domain/storage";
import type { OwnWeddingLimit } from "../../../shared/domain/wedding-limit";
import type { NextOwner, OpenedWedding, Wedding } from "../../../shared/domain/weddings";
import {
  budget,
  count,
  day,
  id,
  lettering,
  look,
  material,
  millis,
  palette,
  receipts,
  role,
  temporaryPassword,
  text,
} from "./fields";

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
  cancelled_at: millis.nullable().describe("Null while it takes place."),
  offered_to: text.describe("Who was offered to own it and hasn't answered; only for those who may hand it over."),
  offered_to_me: z.boolean(),
}) satisfies z.ZodType<Wedding>;

export const nextOwner = z.strictObject({ id, username: z.string(), role }) satisfies z.ZodType<NextOwner>;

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

export const bytes = z.int().describe("In bytes.");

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
  budget,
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

export const invite = z.strictObject({
  id,
  name: text.describe("Who it is for."),
  role,
  receipts,
  budget,
  expires_at: millis,
}) satisfies z.ZodType<Invite>;

export const newInvite = z.strictObject({
  invite,
  token: z.string().describe("The last part of the link, /invite/{token}. Shown only this once."),
}) satisfies z.ZodType<NewInvite>;

export const invitePreview = z.strictObject({
  wedding: z.string(),
  from: text.describe("Who made the link; null for someone who isn't a member."),
  role,
  expires_at: millis,
  username: text.describe("Who is signed in, if anyone."),
  joined: z.boolean().describe("They can open this wedding already."),
  used: z.boolean().describe("They joined it through this link."),
}) satisfies z.ZodType<InvitePreview>;
