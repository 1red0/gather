import { itemRoutes } from "@/features/records/server/resource-routes";
import { tasksResource } from "@/features/records/server/resources";

const routes = itemRoutes(tasksResource);

/**
 * Get a task
 *
 * @operationId getTask
 * @tag Tasks
 * @path idParams
 * @header openWeddingHeader
 * @response 200:task:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such task.
 */
export const GET = routes.GET;

/**
 * Change a task
 *
 * Fields left out stay as they are.
 *
 * @operationId updateTask
 * @tag Tasks
 * @path idParams
 * @header openWeddingHeader
 * @body taskUpdateSchema required
 * @response 200:task:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such task.
 */
export const PATCH = routes.PATCH;

/**
 * Delete a task
 *
 * @operationId deleteTask
 * @tag Tasks
 * @path idParams
 * @header openWeddingHeader
 * @response 200:ok:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such task.
 */
export const DELETE = routes.DELETE;
