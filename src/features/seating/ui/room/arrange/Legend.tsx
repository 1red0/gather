import { t } from "@/shared/i18n";

import type { Layout } from "../../../model/arranging/layouts";
import { tableNumber } from "../../../model/seating";

/** What the picture shows, in words: also for who can't see it. */
export function Legend({ layout: { moving, missing } }: { layout: Layout }) {
  return (
    <p className="arrange-legend" aria-live="polite">
      {moving.size
        ? t("Light green: the tables that would move. The lock: the locked tables.")
        : t("Nothing would move.")}
      {missing.length > 0 && (
        <strong>
          {t("Without a place, left beside the plan: {numbers}.", { numbers: missing.map(tableNumber).join(", ") })}
        </strong>
      )}
    </p>
  );
}
