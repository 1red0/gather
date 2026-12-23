import { getDb } from "@/lib/db";
import { parseId, respond, type RouteParams } from "@/lib/http";
import { removeAttachment } from "@/lib/services/attachments";

/** Removes a receipt; Undo brings it back. */
export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => removeAttachment(await getDb(), parseId((await params).id)));
}
