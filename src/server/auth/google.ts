import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { cookies } from "next/headers";
import { z } from "zod";

import { HttpError } from "@/shared/errors";

import { GOOGLE_CONFIRMED_COOKIE, GOOGLE_NEW_COOKIE, GOOGLE_TRIP_COOKIE, SECURE_COOKIES } from "./cookie";

/*
 * Sign in with Google: OpenID Connect's authorization code flow with PKCE
 * (https://developers.google.com/identity/openid-connect/openid-connect).
 * Google only says who someone is; from there on they have a session of ours,
 * as with a password. Which Google account opens which of ours is in
 * identities.ts.
 *
 * What has to be remembered between requests is kept in short-lived
 * cookies, signed so that not even the browser's owner can change them: the
 * trip to Google, and a Google account nobody has linked yet, while its person
 * chooses a username or signs in to link it. A third says that someone has
 * just confirmed with Google that it's them.
 */

const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const CALLBACK_PATH = "/api/auth/google/callback";

export const TRIP_MS = 10 * 60 * 1000;
export const NEW_ACCOUNT_MS = 30 * 60 * 1000;
export const CONFIRMED_MS = 10 * 60 * 1000;

export const GOOGLE_EXPIRED = "Your Google sign-in has expired. Continue with Google once more.";

/** The app's client at Google; null while it isn't set up, and then nothing about Google shows. */
function googleClient(): { id: string; secret: string } | null {
  const id = process.env.GOOGLE_CLIENT_ID?.trim();
  const secret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return id && secret ? { id, secret } : null;
}

export const googleEnabled = (): boolean => googleClient() !== null;

function requireClient() {
  const client = googleClient();
  if (!client) throw new HttpError(404, "Signing in with Google isn't set up on this server");
  return client;
}

export const googleAccountSchema = z.object({
  /** Google's id for the account. */
  subject: z.string().min(1).max(255),
  /** Google has verified it, so it only takes the form ours are kept in. */
  email: z.string().trim().toLowerCase().min(1).max(320),
});
export type GoogleAccount = z.output<typeof googleAccountSchema>;

const tripSchema = z.object({
  state: z.string(),
  nonce: z.string(),
  verifier: z.string(),
  /** Where to go once signed in. */
  next: z.string(),
  /** To sign in, or something a signed-in user (`userId`) started in Settings: linking, or confirming it's them. */
  purpose: z.enum(["sign-in", "link", "confirm"]),
  userId: z.number().nullable(),
});
export type GoogleTrip = z.output<typeof tripSchema>;

// ---------------------------------------------------------------------------
// Signed cookies
// ---------------------------------------------------------------------------

/** A signature by this server; each cookie has its own name in it, so one can't be passed off as the other. */
function sign(name: string, payload: string): Buffer {
  const key = createHmac("sha256", requireClient().secret).update("gather signed cookies").digest();
  return createHmac("sha256", key).update(`${name}.${payload}`).digest();
}

export function seal(name: string, value: object, ttlMs: number): string {
  const payload = Buffer.from(JSON.stringify({ value, until: Date.now() + ttlMs })).toString("base64url");
  return `${payload}.${sign(name, payload).toString("base64url")}`;
}

/** The value of a sealed cookie; null when it is missing, too old or not made by this server. */
export function unseal<T extends z.ZodType>(name: string, sealed: string | undefined, schema: T): z.output<T> | null {
  const [payload, signature] = (sealed ?? "").split(".");
  if (!payload || !signature) return null;
  const [given, expected] = [Buffer.from(signature, "base64url"), sign(name, payload)];
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const { value, until } = JSON.parse(Buffer.from(payload, "base64url").toString()) as {
    value: unknown;
    until: number;
  };
  return until > Date.now() ? schema.parse(value) : null;
}

async function setSealed(name: string, value: object, ttlMs: number): Promise<void> {
  const expires = new Date(Date.now() + ttlMs);
  // Lax, not strict: it has to come along when Google sends the browser back.
  (await cookies()).set(name, seal(name, value, ttlMs), {
    httpOnly: true,
    secure: SECURE_COOKIES,
    sameSite: "lax",
    path: "/",
    expires,
  });
}

async function clear(name: string): Promise<void> {
  (await cookies()).set(name, "", { httpOnly: true, secure: SECURE_COOKIES, sameSite: "lax", path: "/", maxAge: 0 });
}

const newAccountSchema = googleAccountSchema.extend({
  /** Where they were going, once they have an account. */
  next: z.string(),
});

/** Remembers a Google account with no Gather account, until its person has made or linked one. */
export const rememberNewGoogleAccount = (account: z.output<typeof newAccountSchema>) =>
  setSealed(GOOGLE_NEW_COOKIE, account, NEW_ACCOUNT_MS);
export const clearNewGoogleAccount = () => clear(GOOGLE_NEW_COOKIE);

/** The Google account that has just signed in and is nobody's here yet. */
export async function newGoogleAccount(): Promise<z.output<typeof newAccountSchema>> {
  requireClient();
  const account = unseal(GOOGLE_NEW_COOKIE, (await cookies()).get(GOOGLE_NEW_COOKIE)?.value, newAccountSchema);
  if (!account) throw new HttpError(410, GOOGLE_EXPIRED);
  return account;
}

export const rememberConfirmed = (userId: number) => setSealed(GOOGLE_CONFIRMED_COOKIE, { userId }, CONFIRMED_MS);
export const clearConfirmed = () => clear(GOOGLE_CONFIRMED_COOKIE);

/** Whether this user has just confirmed with Google that it's them. */
export async function hasConfirmed(userId: number): Promise<boolean> {
  if (!googleEnabled()) return false;
  const confirmed = unseal(
    GOOGLE_CONFIRMED_COOKIE,
    (await cookies()).get(GOOGLE_CONFIRMED_COOKIE)?.value,
    z.object({ userId: z.number() }),
  );
  return confirmed?.userId === userId;
}

// ---------------------------------------------------------------------------
// The trip to Google and back
// ---------------------------------------------------------------------------

/** This server's address as the browser sees it; Google only sends people back to those registered with it. */
function callbackUrl(request: Request): string {
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  const protocol = request.headers.get("x-forwarded-proto")?.split(",")[0].trim() || url.protocol.replace(":", "");
  return `${protocol}://${host}${CALLBACK_PATH}`;
}

/** Starts a trip: remembers it in this browser and returns Google's address to go to. */
export async function startTrip(
  request: Request,
  about: Pick<GoogleTrip, "next" | "purpose" | "userId">,
): Promise<string> {
  const { id } = requireClient();
  const random = () => randomBytes(32).toString("base64url");
  const trip: GoogleTrip = { state: random(), nonce: random(), verifier: random(), ...about };
  await setSealed(GOOGLE_TRIP_COOKIE, trip, TRIP_MS);
  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_id: id,
    redirect_uri: callbackUrl(request),
    response_type: "code",
    scope: "openid email",
    state: trip.state,
    nonce: trip.nonce,
    code_challenge: createHash("sha256").update(trip.verifier).digest("base64url"),
    code_challenge_method: "S256",
    // Someone with several Google accounts always gets to choose.
    prompt: "select_account",
  }).toString();
  return url.toString();
}

/** The trip this browser is on, which ends here: it can't be used twice. */
export async function endTrip(): Promise<GoogleTrip | null> {
  if (!googleEnabled()) return null;
  const trip = unseal(GOOGLE_TRIP_COOKIE, (await cookies()).get(GOOGLE_TRIP_COOKIE)?.value, tripSchema);
  await clear(GOOGLE_TRIP_COOKIE);
  return trip;
}

/** Whether Google's answer belongs to this trip, and not to one somebody else started. */
export function isAnswerTo(trip: GoogleTrip, state: string | null): boolean {
  const [given, expected] = [Buffer.from(state ?? ""), Buffer.from(trip.state)];
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const claimsSchema = z.object({
  iss: z.string(),
  aud: z.string(),
  exp: z.number(),
  nonce: z.string(),
  sub: z.string(),
  email: z.string().optional(),
  email_verified: z.boolean().optional(),
});

/**
 * Trades the code Google sent back for who signed in; null when Google hasn't
 * verified their email. The ID token comes straight from Google over HTTPS, so
 * its signature needs no check of its own (OpenID Connect Core, 3.1.3.7); what
 * it says is checked all the same.
 */
export async function readGoogleAccount(
  request: Request,
  trip: GoogleTrip,
  code: string,
): Promise<GoogleAccount | null> {
  const { id, secret } = requireClient();
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: id,
      client_secret: secret,
      redirect_uri: callbackUrl(request),
      code_verifier: trip.verifier,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    // Only Google's error code: never the answer itself, which can hold tokens.
    const { error } = (await response.json().catch(() => ({}))) as { error?: unknown };
    throw new Error(`Google refused the sign-in code: ${response.status} ${typeof error === "string" ? error : ""}`);
  }
  const { id_token } = z.object({ id_token: z.string() }).parse(await response.json());
  const claims = claimsSchema.parse(JSON.parse(Buffer.from(id_token.split(".")[1] ?? "", "base64url").toString()));
  if (
    !ISSUERS.includes(claims.iss) ||
    claims.aud !== id ||
    claims.nonce !== trip.nonce ||
    claims.exp * 1000 <= Date.now()
  ) {
    throw new Error("Google's answer isn't about this sign-in");
  }
  return claims.email && claims.email_verified
    ? googleAccountSchema.parse({ subject: claims.sub, email: claims.email })
    : null;
}
