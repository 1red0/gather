import { getDb } from "@/lib/db";
import { guestCreateSchema } from "@/lib/domain/schemas";
import { parsePagination, readJson, respond } from "@/lib/http";
import { createGuest, listGuests } from "@/lib/services/guests";

export function GET(request: Request) {
  return respond(async () => listGuests(await getDb(), parsePagination(request)));
}

export function POST(request: Request) {
  return respond(async () => createGuest(await getDb(), await readJson(request, guestCreateSchema)));
}
