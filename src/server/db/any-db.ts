import type { Kysely } from "kysely";

/**
 * The database without the app's types: for a table chosen while the app runs,
 * and for one that is still being changed. Kysely can type neither.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyDb = Kysely<any>;
