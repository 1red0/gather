import { getDb } from "@/lib/db";
import { parseId, respond, type RouteParams } from "@/lib/http";
import { finishUpload } from "@/lib/services/attachments";

/** Attaches the file once it has been uploaded. */
export function POST(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => finishUpload(await getDb(), parseId((await params).id)));
}
