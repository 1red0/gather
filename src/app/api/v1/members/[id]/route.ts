import { getDb } from "@/lib/db";
import { memberUpdateSchema } from "@/lib/domain/schemas";
import { parseId, readJson, respond, type RouteParams } from "@/lib/http";
import { removeMember, updateMember } from "@/lib/services/members";

export function PATCH(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => updateMember(await getDb(), parseId((await params).id), await readJson(request, memberUpdateSchema)));
}

export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => removeMember(await getDb(), parseId((await params).id)));
}
