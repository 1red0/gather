/** Who the privacy notice names: only the master account changes it, everyone sees it. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setMaster } from "@/server/auth/master";
import { getDb } from "@/server/db";
import { readContact } from "@/features/privacy/server/contact";

import { TEST_USER, call, signIn, signInAs, type Routes } from "./helpers";

const contact = async () => (await import("@/app/api/v1/contact/route")) as Routes;
const put = async (body: object) => call(await contact(), "PUT", { body });

beforeEach(async () => {
  vi.stubEnv("SUPPORT_EMAIL", "help@example.com");
  await signIn();
});
afterEach(() => vi.unstubAllEnvs());

describe("the contact in the privacy notice", () => {
  it("is the server's email until the master account sets one, and then shows everywhere", async () => {
    await setMaster(await getDb(), TEST_USER.username);
    await signInAs(TEST_USER.username);
    expect((await call(await contact(), "GET")).body).toEqual({ name: null, email: "help@example.com" });

    expect((await put({ name: " Ana Pop ", email: "ana@example.com" })).body).toEqual({
      name: "Ana Pop",
      email: "ana@example.com",
    });
    expect(await readContact(await getDb())).toEqual({ name: "Ana Pop", email: "ana@example.com" });
    const storage = (await import("@/app/api/v1/storage/route")) as Routes;
    expect((await call(storage, "GET")).body).toMatchObject({ contact_email: "ana@example.com" });

    // Set again, and the name taken out.
    expect((await put({ name: "", email: "dan@example.com" })).body).toEqual({ name: null, email: "dan@example.com" });
    expect((await put({ name: "Ana", email: "ana" })).status).toBe(422);
  });

  it("is only for the master account to see and change", async () => {
    // A master signs in first, or the next person to sign in would become it.
    expect((await call(await contact(), "GET")).status).toBe(403);
    expect((await put({ name: "Dan", email: "dan@example.com" })).status).toBe(403);
    expect(await readContact(await getDb())).toEqual({ name: null, email: "help@example.com" });
  });
});
