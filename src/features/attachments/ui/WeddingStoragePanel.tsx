"use client";

import Link from "next/link";

import type { WeddingStorage } from "@/shared/domain/storage";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { SettingsRow } from "@/shared/ui/SettingsRow";

import { StorageBar, storageSize } from "./StorageBar";

/** How to get more: the master account changes the limit, the others write to whoever runs the app. */
function MoreSpace({ contactEmail }: { contactEmail: string | null }) {
  const { isMaster, wedding } = usePlanner();
  if (isMaster)
    return (
      <p className="storage-more">
        <Link href="/weddings">{t("Change each wedding's limit on the Weddings page")}</Link>
      </p>
    );
  if (!contactEmail) return <p className="storage-more">{t("Need more space? Ask whoever runs the app.")}</p>;
  const subject = t("More storage for {name}", { name: wedding?.name ?? "" });
  return (
    <p className="storage-more">
      {t("Need more space? Write how much you need to")}{" "}
      <a href={`mailto:${contactEmail}?subject=${encodeURIComponent(subject)}`}>{contactEmail}</a>
    </p>
  );
}

/** The open wedding's space for receipts, for its admins, and who to ask for more. */
export function WeddingStoragePanel() {
  const { data: storage, error, reload } = useLoaded<WeddingStorage>("/api/v1/storage");

  if (!storage && !error) return null;
  return (
    <SettingsRow
      id="storage"
      title={t("Storage for receipts")}
      hint={t("How much room this wedding's receipts and photos take.")}
    >
      <ErrorMessage error={error} onRetry={reload} />
      {storage && (
        <>
          <StorageBar
            used={storage.used}
            total={storage.limit}
            figures={[
              [t("Used"), storage.used],
              [t("Remaining"), storage.limit - storage.used],
              [t("Total"), storage.limit],
            ]}
          />
          {storage.removed > 0 && (
            <small className="field-hint">
              {t("{size} of it is removed files, kept for a while so they can be brought back.", {
                size: storageSize(storage.removed),
              })}
            </small>
          )}
          <MoreSpace contactEmail={storage.contact_email} />
        </>
      )}
    </SettingsRow>
  );
}
