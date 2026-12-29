/**
 * Next.js gives pages and API routes their own copy of every module, but the
 * server has one database handle, made by whichever opened it first. Here a
 * page (the privacy notice) did, and the API must work all the same.
 */
import { expect, it, vi } from "vitest";

import { call } from "../support/api";
import type { Routes } from "../support/routes";
import { signIn, signInAs } from "../support/accounts";

it("the API knows who is signed in, and refuses a viewer, when a page opened the database first", async () => {
  await (await (await import("@/server/db")).getDb()).destroy();
  delete (globalThis as { __weddingPlannerDb?: unknown }).__weddingPlannerDb;
  vi.resetModules();
  await (await import("@/server/db")).getDb();

  vi.resetModules();
  const guests = (await import("@/app/api/v1/guests/route")) as Routes;
  const guest = { name: "Ana", guest_type: "friend", guest_side: "bride", menu_type: "standard" };
  await signIn();
  expect((await call(guests, "POST", { body: guest })).status).toBe(200);
  expect((await call(guests, "GET")).status).toBe(200);

  const { createUser } = await import("@/server/auth/new-accounts");
  const { getDb } = await import("@/server/db");
  await createUser(await getDb(), "nasii", "godparents password", { role: "viewer" });
  await signInAs("nasii", "godparents password");
  expect((await call(guests, "POST", { body: guest })).status).toBe(403);
});
