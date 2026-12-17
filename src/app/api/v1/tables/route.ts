import { getDb } from "@/lib/db";
import { tableCreateSchema } from "@/lib/domain/schemas";
import { parsePagination, readJson, respond } from "@/lib/http";
import { createTable, listTables } from "@/lib/services/tables";

export function GET(request: Request) {
  return respond(async () => {
    const { offset, limit } = parsePagination(request);
    return listTables(await getDb(), offset, limit);
  });
}

export function POST(request: Request) {
  return respond(async () => createTable(await getDb(), await readJson(request, tableCreateSchema)));
}
