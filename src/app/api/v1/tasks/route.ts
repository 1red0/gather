import { collectionRoutes } from "@/features/records/server/resource-routes";
import { tasksResource } from "@/features/records/server/resources";

const routes = collectionRoutes(tasksResource);

/**
 * List tasks
 *
 * @operationId listTasks
 * @tag Tasks
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:task[]:Done.
 * @responseSet wedding,invalid
 */
export const GET = routes.GET;

/**
 * Add a task
 *
 * @operationId createTask
 * @tag Tasks
 * @header openWeddingHeader
 * @body taskCreateSchema required
 * @response 200:task:Done.
 * @responseSet wedding,invalid
 */
export const POST = routes.POST;
