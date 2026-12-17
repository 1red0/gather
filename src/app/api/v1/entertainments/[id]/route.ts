import { itemRoutes, entertainmentsResource } from "@/lib/services/simple-resource";

export const { GET, PATCH, DELETE } = itemRoutes(entertainmentsResource);
