"use client";

import { MAX_STORAGE_MB, MB, mostToGive, type StorageOverview } from "@/shared/domain/storage";
import { t } from "@/shared/i18n";
import { NumberDialog } from "@/shared/ui/NumberDialog";

import { storageSize } from "./StorageBar";

const nothingDeleted = (used: number) =>
  t("{size} is already used. Nothing is deleted, but no more files can be added.", { size: storageSize(used) });

/** Changes a wedding's limit, and says how much it can be given. */
export function StorageLimitDialog({
  wedding,
  overview,
  onSave,
  onClose,
}: {
  wedding: { id: number; name: string };
  overview: StorageOverview;
  onSave: (limitMb: number) => Promise<void>;
  onClose: () => void;
}) {
  const { used, limit } = overview.weddings.find(({ id }) => id === wedding.id) ?? { used: 0, limit: 0 };
  const most = mostToGive(overview, wedding.id);
  const total = Math.floor(overview.total / MB);
  return (
    <NumberDialog
      title={t("Storage of {name}", { name: wedding.name })}
      label={t("Limit, in MB")}
      hint={
        most > 0
          ? t("You can give it up to {most} MB: the total of {total} MB, less what the other weddings have.", {
              most,
              total,
            })
          : t(
              "The other weddings already have the whole total of {total} MB. Lower one of their limits to make room.",
              { total },
            )
      }
      before={Math.round(limit / MB)}
      max={total}
      notes={(typed) => [
        most > 0 &&
          typed > most &&
          t("This is more than is left to give: the storage can fill up before this wedding reaches its limit."),
        typed * MB < used && nothingDeleted(used),
      ]}
      onSave={onSave}
      onClose={onClose}
    />
  );
}

/** Changes the total, for after the plan at Vercel changes. */
export function StorageTotalDialog({
  overview,
  onSave,
  onClose,
}: {
  overview: StorageOverview;
  onSave: (totalMb: number) => Promise<void>;
  onClose: () => void;
}) {
  return (
    <NumberDialog
      title={t("Total storage")}
      label={t("Total, in MB")}
      hint={t(
        "Keep it below what your Vercel plan allows (1 GB on the free one). On the free plan, going over blocks every receipt for 30 days.",
      )}
      before={Math.round(overview.total / MB)}
      max={MAX_STORAGE_MB}
      notes={(typed) => [typed * MB < overview.used && nothingDeleted(overview.used)]}
      onSave={onSave}
      onClose={onClose}
    />
  );
}
