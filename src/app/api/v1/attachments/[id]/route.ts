import { getDb } from "@/lib/db";
import { parseId, respond, type RouteParams } from "@/lib/http";
import { deletePermanently, removeAttachment } from "@/lib/services/attachments";

/** Removes a receipt; Undo brings it back. With `?permanently=true` nothing does. */
export function DELETE(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const remove = new URL(request.url).searchParams.get("permanently") === "true" ? deletePermanently : removeAttachment;
    return remove(await getDb(), parseId((await params).id));
  });
}
