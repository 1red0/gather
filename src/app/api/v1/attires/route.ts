import { collectionRoutes, attiresResource } from "@/lib/services/simple-resource";

export const { GET, POST } = collectionRoutes(attiresResource);
