/** What the tests of Google sign-in and of emails share: the trip to a made-up Google and back. */
import { randomBytes } from "node:crypto";

import { expect, vi } from "vitest";

import { TEST_USER, call, sentHeaders, type Routes } from "./helpers";

export const googleRoutes = async () => ({
  start: (await import("@/app/api/auth/google/route")) as Routes,
  callback: (await import("@/app/api/auth/google/callback/route")) as Routes,
  signUp: (await import("@/app/api/auth/google/sign-up/route")) as Routes,
  link: (await import("@/app/api/auth/google/link/route")) as Routes,
  login: (await import("@/app/api/auth/login/route")) as Routes,
  password: (await import("@/app/api/auth/password/route")) as Routes,
  me: (await import("@/app/api/auth/me/route")) as Routes,
  logout: (await import("@/app/api/auth/logout/route")) as Routes,
  confirm: (await import("@/app/api/auth/google/confirm/route")) as Routes,
});

export const CLIENT_ID = `${randomBytes(8).toString("hex")}.apps.googleusercontent.com`;
export const ANA = { sub: "1001", email: "ana.pop@example.com" };
export const DAN = { sub: "1002", email: "dan@example.com" };
export const OWN_PASSWORD = "a password of my own";

/** For beforeEach(): sets Google up on the server, and returns what undoes it. */
export function setUpGoogle() {
  vi.stubEnv("GOOGLE_CLIENT_ID", CLIENT_ID);
  vi.stubEnv("GOOGLE_CLIENT_SECRET", randomBytes(16).toString("hex"));
  // What goes wrong is logged; these tests make it go wrong on purpose.
  vi.spyOn(console, "error").mockImplementation(() => {});
  return () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  };
}

/** Opens an address in the browser and returns where it is sent on to. */
export async function visit(
  routes: Routes,
  query: string | URLSearchParams = "",
  headers: Record<string, string> = {},
): Promise<string> {
  const request = new Request(`http://test.local/api?${query}`, { headers });
  sentHeaders.current = request.headers;
  const response = await routes.GET!(request, { params: Promise.resolve({}) });
  expect(response.status).toBe(303);
  return response.headers.get("location")!;
}

/** Goes to Google and returns what it is asked. */
export const start = async (next = "/dashboard") =>
  new URL(await visit((await googleRoutes()).start, new URLSearchParams({ next }))).searchParams;

/** Makes Google answer with this ID token, and keeps what it was asked. */
export function googleSays(claims: object) {
  const asked: URLSearchParams[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    expect(url).toBe("https://oauth2.googleapis.com/token");
    asked.push(init.body as URLSearchParams);
    return Response.json({ id_token: `header.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.signature` });
  });
  return asked;
}

export const claimsFor = (asked: URLSearchParams, account: object) => ({
  iss: "https://accounts.google.com",
  aud: CLIENT_ID,
  exp: Math.floor(Date.now() / 1000) + 3600,
  nonce: asked.get("nonce"),
  email_verified: true,
  ...account,
});

/** Comes back from Google signed in there as `account`. */
export async function comeBack(asked: URLSearchParams, account: object): Promise<string> {
  googleSays(claimsFor(asked, account));
  return visit((await googleRoutes()).callback, new URLSearchParams({ state: asked.get("state")!, code: "a-code" }));
}

export const continueWithGoogle = async (account: object, next?: string) => comeBack(await start(next), account);

/** Makes an account through Google and leaves it signed in. */
export async function signUpWithGoogle(username: string, account = ANA) {
  expect(await continueWithGoogle(account)).toBe("/sign-up/google");
  const result = await call((await googleRoutes()).signUp, "POST", { body: { username } });
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body as { id: number; username: string };
}

export const askToLink = async (current_password: string) =>
  call((await googleRoutes()).link, "POST", { body: { current_password } });

/** Links a Google account from Settings, as whoever is signed in. */
export async function linkFromSettings(account: object, password = TEST_USER.password): Promise<string> {
  const { status, body } = await askToLink(password);
  expect(status, JSON.stringify(body)).toBe(200);
  return comeBack(new URL(body.url).searchParams, account);
}

/** Shows Google it's them, as someone without a password does before choosing one. */
export async function confirmWithGoogle(account: object): Promise<string> {
  const { status, body } = await call((await googleRoutes()).confirm, "POST");
  expect(status, JSON.stringify(body)).toBe(200);
  return comeBack(new URL(body.url).searchParams, account);
}
