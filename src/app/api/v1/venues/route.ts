import { collectionRoutes, venuesResource } from "@/lib/services/simple-resource";

export const { GET, POST } = collectionRoutes(venuesResource);
