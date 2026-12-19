import { getDb } from "@/lib/db";
import { roomSizeSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { getRoomPlan, saveRoomSize } from "@/lib/services/room";

/** The room plan: room size and the things in it (tables come from /tables). */
export function GET() {
  return respond(async () => getRoomPlan(await getDb()));
}

export function PUT(request: Request) {
  return respond(async () => saveRoomSize(await getDb(), await readJson(request, roomSizeSchema)));
}
