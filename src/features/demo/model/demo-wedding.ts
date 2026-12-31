/**
 * The invented wedding visitors try the app with (demo.ts). Nobody and nothing
 * in it is real: no name, address or number may ever be copied from a wedding
 * in the database.
 */
import type { Lang } from "@/shared/i18n";

import type { DemoRows } from "./blank-rows";
import { addExpenses } from "./wedding/expenses";
import { addGuests } from "./wedding/guests";
import { addDayPlan, addDetails, addTasks } from "./wedding/plans";
import { addRoom } from "./wedding/room";
import { addTables } from "./wedding/tables";
import { addVenues } from "./wedding/venues";
import { weddingWriter } from "./wedding/writer";

/** The invented wedding, with what the couple wrote in this language. */
export function demoWedding(lang: Lang): DemoRows {
  const writer = weddingWriter(lang);
  for (const addPart of [addTables, addGuests, addVenues, addExpenses, addTasks, addDayPlan, addDetails, addRoom])
    addPart(writer);
  return writer.rows;
}
