import {
  AliasNode,
  AndNode,
  BinaryOperationNode,
  ColumnNode,
  IdentifierNode,
  OnNode,
  OperationNodeTransformer,
  OperatorNode,
  ParensNode,
  PrimitiveValueListNode,
  ReferenceNode,
  TableNode,
  ValueListNode,
  ValueNode,
  ValuesNode,
  WhereNode,
  type DeleteQueryNode,
  type Generated,
  type InsertQueryNode,
  type JoinNode,
  type Kysely,
  type KyselyPlugin,
  type OperationNode,
  type PluginTransformQueryArgs,
  type PluginTransformResultArgs,
  type QueryResult,
  type RootOperationNode,
  type SelectQueryNode,
  type UnknownRow,
  type UpdateQueryNode,
} from "kysely";

import { AUDITED_TABLES, currentEventId } from "@/lib/audit";

import type { Database } from "./types";

/*
 * Several weddings share the database: every row of these tables belongs to
 * one of them (its `event_id`). Services don't deal with that: this plugin
 * adds the condition to every query, and the id to every new row, from the
 * wedding the request is about (Actor.eventId). Without one it refuses, so a
 * forgotten check shows as an error and never as someone else's guests.
 *
 * It can't see into raw SQL: never name one of these tables inside sql`…`.
 */

export const EVENT_TABLES = [...AUDITED_TABLES, "audit_log"] as const;
type EventTable = (typeof EVENT_TABLES)[number];

/** The tables as they really are: the services' types leave `event_id` out, as they never get to see it. */
type AcrossEvents = {
  [Table in keyof Database]: Table extends EventTable
    ? Database[Table] & { event_id: Generated<number> }
    : Database[Table];
};

/**
 * The database without the plugins, reaching every wedding (and not refusing
 * a view-only account's writes). Only for what is about none in particular:
 * finding the wedding of an RSVP link, the storage cap, backups, migrations.
 */
export const acrossEvents = (db: Kysely<Database>) => db.withoutPlugins() as unknown as Kysely<AcrossEvents>;

const EVENT_COLUMN = "event_id";
const eventTables = new Set<string>(EVENT_TABLES);
const notSupported = (what: string) =>
  new Error(`${what} is not supported on a table that belongs to a wedding (src/lib/db/event-scope.ts)`);

/** What a query calls a table it reads (its name or alias), when it is one of EVENT_TABLES. */
function eventTableIn(node: OperationNode | undefined): string | null {
  if (!node) return null;
  if (AliasNode.is(node)) return eventTableIn(node.node) && IdentifierNode.is(node.alias) ? node.alias.name : null;
  return TableNode.is(node) && eventTables.has(node.table.identifier.name) ? node.table.identifier.name : null;
}

const ofEvent = (table: string): OperationNode =>
  BinaryOperationNode.create(
    ReferenceNode.create(ColumnNode.create(EVENT_COLUMN), TableNode.create(table)),
    OperatorNode.create("="),
    ValueNode.create(currentEventId()),
  );

/** Both conditions; the existing one in parentheses, as raw SQL in it may hold an "or". */
const both = (condition: OperationNode, existing: OperationNode | undefined) =>
  existing ? AndNode.create(condition, ParensNode.create(existing)) : condition;

class EventScoper extends OperationNodeTransformer {
  /** The query read or wrote one of EVENT_TABLES. */
  used = false;

  #limit<T extends { where?: WhereNode }>(query: T, sources: readonly OperationNode[]): T {
    let where = query.where;
    for (const table of sources.map(eventTableIn)) {
      if (!table) continue;
      this.used = true;
      where = WhereNode.create(both(ofEvent(table), where?.where));
    }
    return { ...query, where };
  }

  protected override transformSelectQuery(
    node: SelectQueryNode,
    queryId: PluginTransformQueryArgs["queryId"],
  ): SelectQueryNode {
    const query = super.transformSelectQuery(node, queryId);
    return this.#limit(query, query.from?.froms ?? []);
  }

  protected override transformUpdateQuery(
    node: UpdateQueryNode,
    queryId: PluginTransformQueryArgs["queryId"],
  ): UpdateQueryNode {
    const query = super.transformUpdateQuery(node, queryId);
    const movesRow = query.updates?.some(({ column }) => ColumnNode.is(column) && column.column.name === EVENT_COLUMN);
    if (eventTableIn(query.table) && movesRow) throw notSupported("Moving a row to another wedding");
    return this.#limit(query, [...(query.table ? [query.table] : []), ...(query.from?.froms ?? [])]);
  }

  protected override transformDeleteQuery(
    node: DeleteQueryNode,
    queryId: PluginTransformQueryArgs["queryId"],
  ): DeleteQueryNode {
    const query = super.transformDeleteQuery(node, queryId);
    return this.#limit(query, [...query.from.froms, ...(query.using?.tables ?? [])]);
  }

  protected override transformJoin(node: JoinNode, queryId: PluginTransformQueryArgs["queryId"]): JoinNode {
    const join = super.transformJoin(node, queryId);
    const table = eventTableIn(join.table);
    if (!table) return join;
    this.used = true;
    return { ...join, on: OnNode.create(both(ofEvent(table), join.on?.on)) };
  }

  protected override transformInsertQuery(
    node: InsertQueryNode,
    queryId: PluginTransformQueryArgs["queryId"],
  ): InsertQueryNode {
    const query = super.transformInsertQuery(node, queryId);
    if (!eventTableIn(query.into)) return query;
    this.used = true;
    const { columns, values } = query;
    if (!columns || !values || !ValuesNode.is(values)) throw notSupported("An insert without a list of values");
    if (query.onConflict || query.onDuplicateKey || query.replace || query.orAction)
      throw notSupported("An insert that may change an existing row");
    if (columns.some((column) => column.column.name === EVENT_COLUMN))
      throw notSupported("Choosing the wedding of a new row");
    const id = currentEventId();
    return {
      ...query,
      columns: [...columns, ColumnNode.create(EVENT_COLUMN)],
      values: ValuesNode.create(
        values.values.map((row) =>
          PrimitiveValueListNode.is(row)
            ? PrimitiveValueListNode.create([...row.values, id])
            : ValueListNode.create([...row.values, ValueNode.create(id)]),
        ),
      ),
    };
  }

  protected override transformMergeQuery(): never {
    throw notSupported("A merge");
  }
}

export class EventScope implements KyselyPlugin {
  readonly #scoped = new WeakSet<PluginTransformQueryArgs["queryId"]>();

  transformQuery({ node, queryId }: PluginTransformQueryArgs): RootOperationNode {
    const scoper = new EventScoper();
    const scoped = scoper.transformNode(node, queryId);
    if (scoper.used) this.#scoped.add(queryId);
    return scoped;
  }

  /** Takes the column off the rows again: neither the services nor the API know it. */
  async transformResult({ result, queryId }: PluginTransformResultArgs): Promise<QueryResult<UnknownRow>> {
    if (!this.#scoped.has(queryId)) return result;
    return {
      ...result,
      rows: result.rows.map((row) => {
        const rest = { ...row };
        delete rest[EVENT_COLUMN];
        return rest;
      }),
    };
  }
}
