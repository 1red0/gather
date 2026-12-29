import type { DB } from "@/server/db";

import { listGuests } from "@/features/guests/server/guest-queries";
import { loadPayments } from "@/features/expenses/server/payments";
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
import { listTables } from "@/features/seating/server/tables";

/** More rows than a wedding will ever have: the overview is never paged. */
const ALL = { offset: 0, limit: 100_000 };

/**
 * Every planning list in one response, keyed like the client's resources
 * (`photo-videos` and `other-expenses` included). The dashboard and the expense report need all
 * of them; one request costs one session check and one round trip instead
 * of eight.
 */
export async function getOverview(db: DB) {
  const payments = loadPayments(db);
  const [guests, tables, venues, attires, decorations, entertainments, photoVideos, otherExpenses, tasks] =
    await Promise.all([
      listGuests(db, ALL),
      listTables(db, ALL.offset, ALL.limit),
      listResource(db, venuesResource, ALL.offset, ALL.limit, payments),
      listResource(db, attiresResource, ALL.offset, ALL.limit, payments),
      listResource(db, decorationsResource, ALL.offset, ALL.limit, payments),
      listResource(db, entertainmentsResource, ALL.offset, ALL.limit, payments),
      listResource(db, photoVideosResource, ALL.offset, ALL.limit, payments),
      listResource(db, otherExpensesResource, ALL.offset, ALL.limit, payments),
      listResource(db, tasksResource, ALL.offset, ALL.limit),
    ]);
  return {
    guests,
    tables,
    venues,
    attires,
    decorations,
    entertainments,
    "photo-videos": photoVideos,
    "other-expenses": otherExpenses,
    tasks,
  };
}
