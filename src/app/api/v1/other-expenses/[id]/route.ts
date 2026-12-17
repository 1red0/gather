import { itemRoutes, otherExpensesResource } from "@/lib/services/simple-resource";

export const { GET, PATCH, DELETE } = itemRoutes(otherExpensesResource);
