/** The API's definition isn't open to everyone: only the master account reads it. */
import { expect, it } from "vitest";

import { setMaster } from "@/server/auth/master";
import { getDb } from "@/server/db";

import { signIn, signInAs, TEST_USER } from "../support/accounts";
import { call } from "../support/api";
import { definition } from "../support/api-definition";

it("gives the definition to the master account and to nobody else", async () => {
  expect((await call("definition", "GET")).status).toBe(401);
  await signIn();
  expect((await call("definition", "GET")).status).toBe(403);

  await setMaster(await getDb(), TEST_USER.username);
  await signInAs(TEST_USER.username);
  expect((await call("definition", "GET")).body).toEqual(definition);
});
