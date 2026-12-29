import type {
  KyselyPlugin,
  PluginTransformQueryArgs,
  PluginTransformResultArgs,
  QueryResult,
  RootOperationNode,
  UnknownRow,
} from "kysely";

import { currentActor } from "@/lib/audit";
import { HttpError } from "@/lib/errors";

export const READ_ONLY_MESSAGE = "This account can only view the plan";

const WRITES = new Set<RootOperationNode["kind"]>([
  "InsertQueryNode",
  "UpdateQueryNode",
  "DeleteQueryNode",
  "MergeQueryNode",
]);

/**
 * Refuses every insert, update and delete made on behalf of a view-only
 * account, whatever route or service it comes from, so a missed check in a
 * route can't let the godparents' account change the plan. Sign-in and
 * session bookkeeping run before the account is known, so they still work.
 */
export class ReadOnlyGuard implements KyselyPlugin {
  transformQuery({ node }: PluginTransformQueryArgs): RootOperationNode {
    if (WRITES.has(node.kind) && currentActor().readOnly) throw new HttpError(403, READ_ONLY_MESSAGE);
    return node;
  }

  async transformResult({ result }: PluginTransformResultArgs): Promise<QueryResult<UnknownRow>> {
    return result;
  }
}
