import { t } from "@/shared/i18n";

import { NavIcon } from "./Icons";

/** Why a download button is off; nothing while the page is still loading (`hasData` null). */
export const nothingToDownload = (hasData: boolean | null) =>
  hasData === false ? t("Nothing to download yet") : undefined;

/** Downloads a CSV from the API. Off, as a button since a link can't be, until there is something to put in it. */
export function DownloadCsvLink({ href, hasData }: { href: string; hasData: boolean | null }) {
  const content = (
    <>
      <NavIcon name="download" />
      {t("Download CSV")}
    </>
  );
  if (!hasData) {
    return (
      <button className="button button-secondary" type="button" disabled title={nothingToDownload(hasData)}>
        {content}
      </button>
    );
  }
  return (
    <a className="button button-secondary" href={href} download>
      {content}
    </a>
  );
}
