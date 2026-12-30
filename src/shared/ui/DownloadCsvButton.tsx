"use client";

import { downloadFromApi } from "@/shared/client/download";
import { useToastAction } from "@/shared/hooks/useAction";
import { currentLang, t } from "@/shared/i18n";

import { NavIcon } from "./Icons";
import { usePlanner } from "./PlannerContext";

/** Why a download button is off; nothing while the page is still loading (`hasData` null). */
export const nothingToDownload = (hasData: boolean | null) =>
  hasData === false ? t("Nothing to download yet") : undefined;

/** Downloads a CSV from the API, in the app's language. Off until there is something to put in it, and not in the demo, which has no server. */
export function DownloadCsvButton({
  path,
  query,
  hasData,
}: {
  path: string;
  query?: Record<string, string>;
  hasData: boolean | null;
}) {
  const { busy, run } = useToastAction();
  const { demo } = usePlanner();
  const download = () =>
    run(
      () => downloadFromApi(`${path}?${new URLSearchParams({ ...query, lang: currentLang() }).toString()}`),
      t("The file could not be downloaded. Please try again."),
    );
  if (demo) return null;
  return (
    <button
      className="button button-secondary"
      type="button"
      disabled={!hasData || busy}
      title={nothingToDownload(hasData)}
      aria-busy={busy}
      onClick={() => void download()}
    >
      <NavIcon name="download" />
      {t("Download CSV")}
    </button>
  );
}
