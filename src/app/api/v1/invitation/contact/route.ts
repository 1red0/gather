import { saveQuestionsPhone } from "@/features/event/server/invitation-settings";
import { getDb } from "@/server/db";
import { readJson, respond } from "@/server/http";
import { questionsPhoneSchema } from "@/shared/domain/schemas/appearance";

/**
 * Change the phone guests can call with questions
 *
 * Every RSVP link shows it; null shows none.
 *
 * @operationId setQuestionsPhone
 * @tag RSVP
 * @header openWeddingHeader
 * @body questionsPhoneSchema required
 * @response 200:savedQuestionsPhone:Done.
 * @responseSet wedding,invalid
 */
export function PUT(request: Request) {
  return respond(async () => saveQuestionsPhone(await getDb(), await readJson(request, questionsPhoneSchema)));
}
