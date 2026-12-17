import { getDb } from "@/lib/db";
import { ceremonyGuestsSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { setCeremonyGuests } from "@/lib/services/guests";

/** Sets exactly who attends the church or City Hall ceremony; returns those guests. */
export function PUT(request: Request) {
  return respond(async () => setCeremonyGuests(await getDb(), await readJson(request, ceremonyGuestsSchema)));
}
