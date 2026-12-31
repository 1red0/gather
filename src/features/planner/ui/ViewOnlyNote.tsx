import { t } from "@/shared/i18n";

import type { KnownAccount } from "../hooks/useAccount";

/** Tells someone who may only look why nothing can be changed, before they try. */
export function ViewOnlyNote({ account: { readOnly, noWedding, cancelledAt, ask } }: { account: KnownAccount }) {
  // A cancelled wedding says so itself, and nobody can let them change it.
  if (!readOnly || noWedding || cancelledAt !== null) return null;
  return (
    <p className="view-only-note" role="note">
      {ask
        ? t("You can look at the plan, but not change it. If you want to, ask {name}.", { name: ask })
        : t("You can look at the plan, but not change it.")}
    </p>
  );
}
