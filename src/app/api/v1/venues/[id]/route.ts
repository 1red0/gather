import { itemRoutes, venuesResource } from "@/lib/services/simple-resource";

export const { GET, PATCH, DELETE } = itemRoutes(venuesResource);
