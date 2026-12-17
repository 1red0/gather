import { collectionRoutes, photoVideosResource } from "@/lib/services/simple-resource";

export const { GET, POST } = collectionRoutes(photoVideosResource);
