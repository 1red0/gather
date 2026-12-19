import { getDb } from "@/lib/db";
import { roomFeatureCreateSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { addRoomFeature } from "@/lib/services/room";

export function POST(request: Request) {
  return respond(async () => addRoomFeature(await getDb(), await readJson(request, roomFeatureCreateSchema)));
}
