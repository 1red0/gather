"use client";

import { useState } from "react";

import { useAction } from "@/shared/hooks/useAction";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { NavIcon } from "@/shared/ui/Icons";
import { SmallDialog } from "@/shared/ui/SmallDialog";

import { downloadEverything, type Progress } from "../model/everything";

interface WhichWedding {
  id: number;
  name: string;
}

/** What the download holds, said before it is made. */
export const whatIsInIt = () =>
  t(
    "One ZIP file with the guests, the tables, the suppliers, the payments, the tasks and the day plan as spreadsheets, and the receipts and photos you may see.",
  );

function progressText(progress: Progress | null): string {
  if (!progress) return t("Gathering the lists…");
  return t("File {number} of {total}…", { number: progress.done + 1, total: progress.total });
}

/** Downloads a copy of a wedding's whole plan, the open one or another, and says how far it got. */
export function DownloadEverything({ wedding }: { wedding: WhichWedding }) {
  const { busy, error, run } = useAction();
  const [progress, setProgress] = useState<Progress | null>(null);
  const [lost, setLost] = useState<string[]>([]);
  const download = () => {
    setProgress(null);
    setLost([]);
    return run(
      async () => setLost(await downloadEverything(wedding, setProgress)),
      t("The file could not be downloaded. Please try again."),
    );
  };
  return (
    <div className="download-everything">
      <button
        className="button button-secondary"
        type="button"
        disabled={busy}
        aria-busy={busy}
        onClick={() => void download()}
      >
        <NavIcon name="download" />
        {t("Download everything")}
      </button>
      <p className="field-hint" role="status">
        {busy && progressText(progress)}
        {lost.length > 0 &&
          t("These files could not be read and are missing from it: {names}.", { names: lost.join(", ") })}
      </p>
      <ErrorMessage error={error} />
    </div>
  );
}

/** The same in a dialog, from a wedding's menu. */
export function DownloadDialog({ wedding, onClose }: { wedding: WhichWedding; onClose: () => void }) {
  return (
    <SmallDialog title={wedding.name} onClose={onClose}>
      {() => (
        <div className="member-form">
          <p className="page-description">{whatIsInIt()}</p>
          <DownloadEverything wedding={wedding} />
        </div>
      )}
    </SmallDialog>
  );
}
