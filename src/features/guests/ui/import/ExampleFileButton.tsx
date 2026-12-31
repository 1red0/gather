import { useEffect, useState } from "react";

import { onFileSaved } from "@/shared/client/download";
import { shareFile } from "@/shared/client/installed";
import { aboutSaved } from "@/shared/client/saved-file";
import { useToastAction } from "@/shared/hooks/useAction";
import { t } from "@/shared/i18n";
import { doNothing } from "@/shared/nothing";
import { NavIcon } from "@/shared/ui/Icons";

import { downloadExample } from "../../model/import/example-file";

/** Said here, as the page's own message about a download stays behind the dialog. */
function Saved({ file }: { file: File }) {
  const { said, canShare } = aboutSaved(file);
  return (
    <>
      <span>{said}</span>
      {canShare && (
        <button
          className="button button-secondary"
          type="button"
          onClick={() => void shareFile(file).then(doNothing, doNothing)}
        >
          {t("Open or share")}
        </button>
      )}
    </>
  );
}

/** A filled list to look at, or to change and bring back. */
export function ExampleFileButton() {
  const { busy, run } = useToastAction();
  const [saved, setSaved] = useState<File | null>(null);
  useEffect(() => onFileSaved(({ file, isDownload }) => setSaved(isDownload ? file : null)), []);

  const download = () => run(downloadExample, t("The file could not be downloaded. Please try again."));
  return (
    <>
      <button className="button button-secondary" type="button" disabled={busy} onClick={() => void download()}>
        <NavIcon name="download" />
        {t("See an example")}
      </button>
      <div className="import-saved" role="status">
        {saved && <Saved file={saved} />}
      </div>
    </>
  );
}
