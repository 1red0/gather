import { getDb } from "@/lib/db";
import { contactSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { getContact, setContact } from "@/lib/services/contact";

/** Who runs the app, as the privacy notice names them, for the master account to change. */
export function GET() {
  return respond(async () => getContact(await getDb()), { anyWedding: true });
}

export function PUT(request: Request) {
  return respond(async () => setContact(await getDb(), await readJson(request, contactSchema)), { anyWedding: true });
}
