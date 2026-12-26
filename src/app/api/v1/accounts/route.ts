import { getDb } from "@/lib/db";
import { accountCreateSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { createAccount, listAccounts } from "@/lib/services/accounts";

/** Every account, for the master account only. */
export function GET() {
  return respond(async () => listAccounts(await getDb()), { anyWedding: true });
}

export function POST(request: Request) {
  return respond(async () => createAccount(await getDb(), (await readJson(request, accountCreateSchema)).username), { anyWedding: true });
}
