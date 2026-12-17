import { itemRoutes, attiresResource } from "@/lib/services/simple-resource";

export const { GET, PATCH, DELETE } = itemRoutes(attiresResource);
