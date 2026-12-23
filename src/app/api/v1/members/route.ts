import { getDb } from "@/lib/db";
import { memberCreateSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { addMember, listMembers } from "@/lib/services/members";

/** Every account and what it may do. Only for accounts with full access, like the rest of /members. */
export function GET() {
  return respond(async () => listMembers(await getDb()));
}

export function POST(request: Request) {
  return respond(async () => addMember(await getDb(), await readJson(request, memberCreateSchema)));
}
