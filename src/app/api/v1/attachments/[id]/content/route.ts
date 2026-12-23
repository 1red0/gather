import { getDb } from "@/lib/db";
import { parseId, respond, respondWith, type RouteParams } from "@/lib/http";
import { openAttachment, receiveFile } from "@/lib/services/attachments";

/** The file itself. */
export function GET(_request: Request, { params }: RouteParams<"id">) {
  return respondWith(async () => openAttachment(await getDb(), parseId((await params).id)));
}

/** Receives the file where there is no Blob store (development, tests). */
export function PUT(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    await receiveFile(await getDb(), parseId((await params).id), request);
    return { ok: true };
  });
}
