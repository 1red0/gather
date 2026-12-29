import type { DB } from "../db";
import { HttpError } from "@/shared/errors";

import type { GoogleAccount } from "./google";
import { NO_PASSWORD, hasPassword, refuseBlocked } from "./check-password";
import { emailTaken, usernameSchema } from "./identity-fields";
import { insertSignedUp } from "./new-accounts";
import { mustChange, type PublicUser } from "./temporary-password";

/*
 * Which Google account opens which of ours. An account is found by Google's id
 * for it, never by email: a Google account nobody has linked opens nothing
 * until its person makes a new account or proves, with the password, which one
 * is theirs. The email only says that there is an account already: then no
 * second one can be made with it.
 */

const provider = "google" as const;

/** Signs in whoever linked this Google account; null when nobody has. Throws 403 when their account is blocked. */
export async function authenticateWithGoogle(db: DB, { subject }: GoogleAccount): Promise<PublicUser | null> {
  const user = await db
    .selectFrom("user_identities")
    .innerJoin("users", "users.id", "user_identities.user_id")
    // All of them: a preview whose database lacks the newest column must still let people in.
    .selectAll("users")
    .where("provider", "=", provider)
    .where("subject", "=", subject)
    .executeTakeFirst();
  if (!user) return null;
  refuseBlocked(user);
  await db.updateTable("users").set({ last_login_at: Date.now() }).where("id", "=", user.id).execute();
  return { id: user.id, username: user.username, ...mustChange(user) };
}

/**
 * Lets a Google account open an account of ours, whose email becomes that of
 * the Google account. Throws 409 when either is already linked to another, or
 * the email belongs to another account.
 */
export async function linkGoogle(db: DB, userId: number, google: GoogleAccount): Promise<void> {
  await db.transaction().execute((trx) => linkWithin(trx, userId, google));
}

async function linkWithin(db: DB, userId: number, { subject, email }: GoogleAccount): Promise<void> {
  const created = await db
    .insertInto("user_identities")
    .values({ user_id: userId, provider, subject, linked_at: Date.now() })
    // Also when two requests link at once.
    .onConflict((conflict) => conflict.doNothing())
    .returning("id")
    .executeTakeFirst();
  if (created) {
    if (await emailTaken(db, email, userId))
      throw new HttpError(409, "Another Gather account already has this Google account's email");
    await db.updateTable("users").set({ email }).where("id", "=", userId).execute();
    return;
  }
  const owner = await db
    .selectFrom("user_identities")
    .select("user_id")
    .where("provider", "=", provider)
    .where("subject", "=", subject)
    .executeTakeFirst();
  if (owner?.user_id === userId) return;
  throw new HttpError(
    409,
    owner
      ? "This Google account is already linked to another Gather account"
      : "Your account already has another Google account linked. Unlink that one in Settings first.",
  );
}

/** What Settings shows: the email, whether it is that of a linked Google account, and whether there is a password. */
export async function signInMethods(
  db: DB,
  userId: number,
): Promise<{ email: string | null; linked: boolean; has_password: boolean }> {
  const user = await db
    .selectFrom("users")
    .select(["password_hash", "email"])
    .where("id", "=", userId)
    .executeTakeFirstOrThrow();
  const google = await db
    .selectFrom("user_identities")
    .select("id")
    .where("provider", "=", provider)
    .where("user_id", "=", userId)
    .executeTakeFirst();
  return { email: user.email, linked: Boolean(google), has_password: hasPassword(user) };
}

/** Whether this Google account is the one that opens this account. */
export async function isLinkedTo(db: DB, userId: number, { subject }: GoogleAccount): Promise<boolean> {
  return Boolean(
    await db
      .selectFrom("user_identities")
      .select("id")
      .where("provider", "=", provider)
      .where("subject", "=", subject)
      .where("user_id", "=", userId)
      .executeTakeFirst(),
  );
}

/** Changes the email of an account; with Google linked it is the Google account's. */
export async function setEmail(db: DB, userId: number, email: string | null): Promise<void> {
  if ((await signInMethods(db, userId)).linked)
    throw new HttpError(409, "The email is that of the linked Google account");
  if (email !== null && (await emailTaken(db, email, userId)))
    throw new HttpError(409, "Another account already has this email");
  await db.updateTable("users").set({ email }).where("id", "=", userId).execute();
}

/** Stops the linked Google account from signing in; only for someone who can still sign in with a password. */
export async function unlinkGoogle(db: DB, userId: number): Promise<void> {
  if (!(await signInMethods(db, userId)).has_password)
    throw new HttpError(409, "Choose a password first, so you can still sign in");
  await db.deleteFrom("user_identities").where("provider", "=", provider).where("user_id", "=", userId).execute();
}

/** Makes an account, in no wedding, that this Google account signs in to. */
export async function signUpWithGoogle(db: DB, username: string, google: GoogleAccount): Promise<PublicUser> {
  const name = usernameSchema.parse(username);
  const { email } = google;
  return db.transaction().execute(async (trx) => {
    const user = await insertSignedUp(trx, { username: name, email, password_hash: NO_PASSWORD });
    await linkWithin(trx, user.id, google);
    return user;
  });
}

/** A free username made from the email's first part, to start from; empty when there is none. */
export async function suggestUsername(db: DB, email: string): Promise<string> {
  const base = email
    .split("@")[0]
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, ".")
    .slice(0, 60);
  const choices = [base, ...[2, 3, 4, 5].map((number) => `${base}${number}`)].filter(
    (name) => usernameSchema.safeParse(name).success,
  );
  if (!choices.length) return "";
  const taken = new Set(
    (await db.selectFrom("users").select("username").where("username", "in", choices).execute()).map(
      (user) => user.username,
    ),
  );
  return choices.find((name) => !taken.has(name)) ?? "";
}
