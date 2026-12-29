/** Sign in with Google: the trip there and back, new accounts, and linking one to an account. Google itself is made up here. */
import { getDb } from "@/server/db";
import { call } from "../support/api";

export const me = async () => (await call("me", "GET")).body;
export const links = async () =>
  (await getDb()).selectFrom("user_identities").select(["user_id", "subject"]).orderBy("id").execute();
