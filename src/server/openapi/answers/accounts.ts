import { z } from "zod";

import type { Account, AccountPassword } from "../../../shared/domain/accounts";
import type { OwnAccount } from "../../../shared/domain/own-account";
import type { UsualWeddingLimit } from "../../../shared/domain/wedding-limit";
import type { PublicUser } from "../../auth/temporary-password";
import {
  budget,
  count,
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
  budget,
  wedding: z
    .strictObject({ id, name: z.string(), cancelled_at: millis.nullable() })
    .nullable()
    .describe("The one that is open; null when they are in none."),
  weddings: z.int().describe("How many weddings they can open."),
  ask: text.optional().describe("For a viewer: the admin who can let them change the wedding."),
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
      z.strictObject({
        id,
        name: z.string(),
        members: z
          .array(
            z.strictObject({
              id,
              username: z.string(),
              role,
              can_take: z.boolean().describe("Whether it can be left to them."),
            }),
          )
          .describe("The others in it."),
      }),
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
