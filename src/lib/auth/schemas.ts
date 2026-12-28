import { z } from "zod";

import { passwordSchema } from "./users";

/*
 * What the routes under /api/auth take. Usernames and emails are only bounded
 * here: the routes check them one after the other with usernameSchema and
 * emailSchema (users.ts), so a form shows one thing to correct at a time.
 */

const username = z.string().max(256);
const email = z.string().max(1024);
const typedPassword = z.string().max(1024);

export const loginSchema = z.strictObject({
  username,
  password: typedPassword,
  /** Also links the Google account that has just signed in and isn't linked to anyone. */
  link_google: z.literal(true).optional(),
});

export const signUpSchema = z.strictObject({ username, email, password: typedPassword });

/** A new username, or the one a new Google account asks for. */
export const usernameChangeSchema = z.strictObject({ username });

export const emailChangeSchema = z.strictObject({ email });

export const passwordChangeSchema = z.strictObject({
  /** Not needed to replace a temporary password; someone who has none (they sign in with Google) confirms with Google instead. */
  current_password: typedPassword.optional(),
  new_password: passwordSchema,
});

/** The password typed again, before something that would let another person in. */
export const passwordConfirmationSchema = z.strictObject({ current_password: typedPassword });

export const accountDeletionSchema = z.strictObject({
  /** Someone who has none (they sign in with Google) confirms with Google instead. */
  current_password: typedPassword.optional(),
  /** The weddings to delete too: at least all those that can't stay without them. */
  delete_weddings: z.array(z.int().positive()).max(10_000),
});
