import type { DB } from "@/lib/db";

import { listGuests } from "./guests";
import {
  attiresResource,
  decorationsResource,
  entertainmentsResource,
  listResource,
  otherExpensesResource,
  photoVideosResource,
  tasksResource,
  venuesResource,
} from "./simple-resource";
import { listTables } from "./tables";

/** More rows than a wedding will ever have: the overview is never paged. */
const ALL = { offset: 0, limit: 100_000 };

/**
 * Every planning list in one response, keyed like the client's resources
 * (`photo-videos` and `other-expenses` included). The dashboard and the expense report need all
 * of them; one request costs one session check and one round trip instead
 * of eight.
 */
export async function getOverview(db: DB) {
  const [guests, tables, venues, attires, decorations, entertainments, photoVideos, otherExpenses, tasks] = await Promise.all([
    listGuests(db, ALL),
    listTables(db, ALL.offset, ALL.limit),
    listResource(db, venuesResource, ALL.offset, ALL.limit),
    listResource(db, attiresResource, ALL.offset, ALL.limit),
    listResource(db, decorationsResource, ALL.offset, ALL.limit),
    listResource(db, entertainmentsResource, ALL.offset, ALL.limit),
    listResource(db, photoVideosResource, ALL.offset, ALL.limit),
    listResource(db, otherExpensesResource, ALL.offset, ALL.limit),
    listResource(db, tasksResource, ALL.offset, ALL.limit),
  ]);
  return { guests, tables, venues, attires, decorations, entertainments, "photo-videos": photoVideos, "other-expenses": otherExpenses, tasks };
}
