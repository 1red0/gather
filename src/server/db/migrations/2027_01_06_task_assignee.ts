/** Who takes care of a task. */

import type { AnyDb } from "./ddl";

export const up = (db: AnyDb): Promise<void> => db.schema.alterTable("tasks").addColumn("assignee", "text").execute();

export const down = (db: AnyDb): Promise<void> => db.schema.alterTable("tasks").dropColumn("assignee").execute();
