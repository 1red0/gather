import type { KyselyPlugin, RootOperationNode } from "kysely";

import { refuse } from "@/shared/errors";

import { currentActor } from "../actor";

const WRITES = new Set<RootOperationNode["kind"]>([
  "InsertQueryNode",
  "UpdateQueryNode",
  "DeleteQueryNode",
  "MergeQueryNode",
]);

/**
 * Refuses every insert, update and delete made on behalf of a view-only
 * account, whatever route or service it comes from, so a missed check in a
 * route can't let the godparents' account change the plan. The same goes for
 * everybody in a wedding that was cancelled. Sign-in and
 * session bookkeeping run before the account is known, so they still work.
 */
export const readOnlyGuard = (): KyselyPlugin => ({
  transformQuery({ node }) {
    if (!WRITES.has(node.kind)) return node;
    const { readOnly, cancelled } = currentActor();
    if (cancelled) throw refuse(403, "weddingCancelled");
    if (readOnly) throw refuse(403, "viewOnly");
    return node;
  },

  transformResult: ({ result }) => Promise.resolve(result),
});
