"use client";

import type { Attachment } from "@/shared/domain/attachments";
import { useAction } from "@/shared/hooks/useAction";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { SmallDialog } from "@/shared/ui/SmallDialog";

import type { FileEditing } from "../hooks/useFileEditing";

export const irreversible = () =>
  t("It is deleted from the storage too. This is irreversible: nobody can bring it back.");

/** Asks how to delete a file: so that it can come back, or for good. */
export function DeleteFileDialog({
  file,
  editing,
  onClose,
}: {
  file: Attachment;
  editing: FileEditing;
  onClose: () => void;
}) {
  const { busy, error, run: start } = useAction();

  async function run(work: (file: Attachment) => Promise<void>) {
    if (await start(() => work(file), t("The file could not be changed."))) onClose();
  }

  return (
    <SmallDialog title={t("Delete {name}?", { name: file.file_name })} onClose={onClose}>
      {(close) => (
        <div className="member-form delete-file">
          <div>
            <button
              className="button button-secondary"
              type="button"
              disabled={busy}
              aria-describedby="delete-file-hint"
              onClick={() => run(editing.remove)}
            >
              {t("Delete")}
            </button>
            <small className="field-hint" id="delete-file-hint">
              {t("You can bring it back from the history for 30 days, or less if the storage fills up.")}
            </small>
          </div>
          <div>
            <button
              className="button button-secondary discard-button"
              type="button"
              disabled={busy}
              aria-describedby="delete-permanently-hint"
              onClick={() => run(editing.deletePermanently)}
            >
              {t("Delete permanently")}
            </button>
            <small className="field-hint" id="delete-permanently-hint">
              {irreversible()}
            </small>
          </div>
          <ErrorMessage error={error} />
          <button className="button button-quiet" type="button" onClick={close}>
            {t("Cancel")}
          </button>
        </div>
      )}
    </SmallDialog>
  );
}
