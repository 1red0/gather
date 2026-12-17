import { itemRoutes, photoVideosResource } from "@/lib/services/simple-resource";

export const { GET, PATCH, DELETE } = itemRoutes(photoVideosResource);
