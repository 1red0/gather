import { collectionRoutes, entertainmentsResource } from "@/lib/services/simple-resource";

export const { GET, POST } = collectionRoutes(entertainmentsResource);
