import type { KyselyPlugin, RootOperationNode } from "kysely";

import { currentActor } from "../actor";
import { HttpError } from "@/shared/errors";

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
export const readOnlyGuard = (): KyselyPlugin => ({
  transformQuery({ node }) {
    if (WRITES.has(node.kind) && currentActor().readOnly) throw new HttpError(403, READ_ONLY_MESSAGE);
    return node;
  },

  transformResult: ({ result }) => Promise.resolve(result),
});
