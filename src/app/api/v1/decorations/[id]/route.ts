import { itemRoutes, decorationsResource } from "@/lib/services/simple-resource";

export const { GET, PATCH, DELETE } = itemRoutes(decorationsResource);
