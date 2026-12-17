import { collectionRoutes, otherExpensesResource } from "@/lib/services/simple-resource";

export const { GET, POST } = collectionRoutes(otherExpensesResource);
