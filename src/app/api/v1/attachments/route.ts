import { getDb } from "@/lib/db";
import { PAID_TABLES } from "@/lib/domain/enums";
import { attachmentSchema } from "@/lib/domain/schemas";
import { parseEnum, parseId, readJson, respond } from "@/lib/http";
import { listAttachments, startUpload } from "@/lib/services/attachments";
import { moveOldFilesOnce } from "@/lib/services/wedding-files";

/** Every receipt, or with `item_table` and `item_id` those of one expense. */
export function GET(request: Request) {
  return respond(async () => {
    const params = new URL(request.url).searchParams;
    const table = params.get("item_table");
    const id = params.get("item_id");
    const item = table === null && id === null ? undefined : { table: parseEnum(table ?? "", PAID_TABLES, "item_table"), id: parseId(id ?? "", "item_id") };
    const db = await getDb();
    const files = await listAttachments(db, item);
    moveOldFilesOnce(db);
    return files;
  });
}

/** Starts an upload: answers with the address to PUT the file to. */
export function POST(request: Request) {
  return respond(async () => startUpload(await getDb(), await readJson(request, attachmentSchema)));
}
