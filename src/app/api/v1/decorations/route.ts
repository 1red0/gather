import { collectionRoutes, decorationsResource } from "@/lib/services/simple-resource";

export const { GET, POST } = collectionRoutes(decorationsResource);
