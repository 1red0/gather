"use client";

import { givenAway, type StorageOverview } from "@/shared/domain/storage";
import { t } from "@/shared/i18n";

import { StorageBar } from "./StorageBar";

/** The master account's view: how much the whole app has left, and how much of it isn't promised to a wedding yet. */
export function StorageOverviewPanel({ overview, onChange }: { overview: StorageOverview; onChange: () => void }) {
  const given = givenAway(overview);
  return (
    <section className="insight-panel storage-overview" aria-labelledby="storage-overview-title">
      <div className="panel-heading">
        <h2 id="storage-overview-title">{t("Storage for receipts")}</h2>
        <button className="button button-secondary" type="button" onClick={onChange}>
          {t("Change the total")}
        </button>
      </div>
      <StorageBar
        used={overview.used}
        total={overview.total}
        figures={[
          [t("Used"), overview.used],
          [t("Remaining"), overview.total - overview.used],
          [t("Total"), overview.total],
          [t("Given to weddings"), given],
          [t("Left to give"), overview.total - given],
        ]}
      />
      {given > overview.total && (
        <p className="field-hint" role="status">
          {t(
            "The weddings' limits add up to more than the total, so it can fill up before each of them reaches its own.",
          )}
        </p>
      )}
    </section>
  );
}
