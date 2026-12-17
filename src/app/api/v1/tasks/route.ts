import { collectionRoutes, tasksResource } from "@/lib/services/simple-resource";

export const { GET, POST } = collectionRoutes(tasksResource);
