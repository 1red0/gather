import { refuse } from "@/shared/errors";
import type { DB } from "../db";

/*
 * Slows down guessing from one network address: failed logins (on top of the
 * per-account lockout) and unknown RSVP and invite links. Failures are counted in a
 * sliding window in the database, so every server instance shares them.
 * Sign-ups are slowed down the same way, but there every try counts.
 */

export interface ThrottleRule {
  kind: string;
  /** Failures allowed per window before requests are refused. */
  max: number;
  windowMs: number;
}

export const LOGIN_RULE: ThrottleRule = { kind: "login", max: 20, windowMs: 15 * 60 * 1000 };
/** Every try, as each either makes an account or tells whether a username is taken. */
export const SIGN_UP_RULE: ThrottleRule = { kind: "sign-up", max: 10, windowMs: 15 * 60 * 1000 };
/** Unknown, used or expired invite links. */
export const INVITE_RULE: ThrottleRule = { kind: "invite", max: 30, windowMs: 15 * 60 * 1000 };
/** Unknown or stopped calendar links. */
export const CALENDAR_RULE: ThrottleRule = { kind: "calendar", max: 30, windowMs: 15 * 60 * 1000 };
export const RSVP_RULE: ThrottleRule = { kind: "rsvp", max: 30, windowMs: 15 * 60 * 1000 };

const KEEP_MS = 24 * 60 * 60 * 1000;

/**
 * The caller's address. On Vercel the platform sets x-forwarded-for itself,
 * so its first entry can be trusted; elsewhere this is best effort.
 */
export function clientAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (forwarded || request.headers.get("x-real-ip")?.trim() || "unknown").slice(0, 100);
}

/** Throws 429 when this address has used up its failures for the window. */
export async function assertNotThrottled(db: DB, rule: ThrottleRule, key: string): Promise<void> {
  const row = await db
    .selectFrom("throttle_events")
    .select((eb) => eb.fn.countAll().as("count"))
    .where("kind", "=", rule.kind)
    .where("key", "=", key)
    .where("at", ">", Date.now() - rule.windowMs)
    .executeTakeFirstOrThrow();
  if (Number(row.count) >= rule.max) {
    throw refuse(429, "tooManyTriesFromNetwork");
  }
}

export async function noteFailure(db: DB, rule: ThrottleRule, key: string): Promise<void> {
  const now = Date.now();
  await db
    .deleteFrom("throttle_events")
    .where("at", "<", now - KEEP_MS)
    .execute();
  await db.insertInto("throttle_events").values({ kind: rule.kind, key, at: now }).execute();
}
