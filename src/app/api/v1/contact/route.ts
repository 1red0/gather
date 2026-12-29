import { getDb } from "@/server/db";
import { contactSchema } from "@/shared/domain/schemas/accounts";
import { readJson, respond } from "@/server/http";
import { getContact, setContact } from "@/features/privacy/server/contact";

/**
 * Get who the privacy notice names
 *
 * @operationId getContact
 * @tag Accounts
 * @response 200:contact:Done.
 * @responseSet account
 * @add 403:errorAnswer:Only for the master account.
 */
export function GET() {
  return respond(async () => getContact(await getDb()), { anyWedding: true });
}

/**
 * Change who the privacy notice names
 *
 * @operationId setContact
 * @tag Accounts
 * @body contactSchema required
 * @response 200:contact:Done.
 * @responseSet account,invalid
 * @add 403:errorAnswer:Only for the master account.
 */
export function PUT(request: Request) {
  return respond(async () => setContact(await getDb(), await readJson(request, contactSchema)), { anyWedding: true });
}
