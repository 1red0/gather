import { sql, type ColumnDefinitionBuilder, type RawBuilder } from "kysely";

import type { AnyDb } from "../any-db";
import type { DialectName } from "../config";

export type { AnyDb };

/** What SQLite and PostgreSQL write differently when a table is made or changed. */
export interface Ddl {
  dialect: DialectName;
  /** Makes a column the row's number, given by the database. */
  id: (column: ColumnDefinitionBuilder) => ColumnDefinitionBuilder;
  booleanType: "boolean" | "integer";
  yes: RawBuilder<unknown>;
  no: RawBuilder<unknown>;
}

/** One change of the database's tables, in a file of its own. Leave `down` out when nothing can be put back. */
export interface MigrationStep {
  up: (db: AnyDb, ddl: Ddl) => Promise<void>;
  down?: (db: AnyDb, ddl: Ddl) => Promise<void>;
}

const POSTGRES: Ddl = {
  dialect: "postgres",
  id: (column) => column.primaryKey().generatedByDefaultAsIdentity(),
  booleanType: "boolean",
  yes: sql.raw("true"),
  no: sql.raw("false"),
};

const SQLITE: Ddl = {
  dialect: "sqlite",
  id: (column) => column.primaryKey().autoIncrement(),
  booleanType: "integer",
  yes: sql.raw("1"),
  no: sql.raw("0"),
};

export const ddlOf = (dialect: DialectName): Ddl => (dialect === "postgres" ? POSTGRES : SQLITE);
