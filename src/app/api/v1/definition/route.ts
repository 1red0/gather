import { getDefinition } from "@/features/api-reference/server/definition";
import { respond } from "@/server/http";

/**
 * Get this definition
 *
 * The OpenAPI document that describes the API.
 *
 * @operationId getDefinition
 * @tag Overview and exports
 * @response 200:apiDefinition:Done.
 * @responseSet account
 * @add 403:errorAnswer:Only for the master account.
 */
export function GET() {
  return respond(() => Promise.resolve(getDefinition()), { anyWedding: true });
}
