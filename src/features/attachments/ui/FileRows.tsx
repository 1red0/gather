import { locale, t } from "@/shared/i18n";
import type { Attachment } from "@/shared/domain/attachments";
import { NavIcon } from "@/shared/ui/Icons";

import { fileSize, fileUrl } from "../model/attachments";
import type { Upload } from "../model/uploads";

const RemoveButton = ({ name, disabled, onClick }: { name: string; disabled?: boolean; onClick: () => void }) => (
  <button
    className="icon-button"
    type="button"
    disabled={disabled}
    aria-label={t("Remove file {name}", { name })}
    onClick={onClick}
  >
    ×
  </button>
);

/** A file that is attached: opens in another tab. */
export const FileRow = ({
  file,
  busy,
  onRemove,
}: {
  file: Attachment;
  busy: boolean;
  onRemove?: (() => void) | undefined;
}) => (
  <li className="attachment">
    <NavIcon name={file.content_type.startsWith("image/") ? "photo" : "documents"} />
    <a href={fileUrl(file)} target="_blank" rel="noopener">
      {file.file_name}
    </a>
    <small>
      {fileSize(file.size, locale())} · {new Date(file.created_at).toLocaleDateString(locale())}
    </small>
    {onRemove && <RemoveButton name={file.file_name} disabled={busy} onClick={onRemove} />}
  </li>
);

/** A file just removed, which can come back or be deleted for good. */
export const RemovedRow = ({
  file,
  busy,
  permanently,
  onUndo,
  onDelete,
}: {
  file: Attachment;
  busy: boolean;
  permanently: boolean;
  onUndo?: (() => void) | undefined;
  onDelete: () => void;
}) => (
  <li className="attachment is-removed">
    <NavIcon name="trash" />
    <span className="attachment-name">{file.file_name}</span>
    <small role="status">{permanently ? t("Deleted permanently") : t("Removed")}</small>
    {onUndo && (
      <button className="link-button" type="button" disabled={busy} onClick={onUndo}>
        {t("Undo")}
      </button>
    )}
    {!permanently && (
      <button className="link-button is-danger" type="button" disabled={busy} onClick={onDelete}>
        {t("Delete permanently")}
      </button>
    )}
  </li>
);

function uploadStatus({ status, error, percent }: Upload): string | undefined {
  if (status === "failed") return error;
  if (status === "waiting") return t("Added when you save");
  return status === "sending" ? t("Uploading… {n}%", { n: percent }) : t("Preparing…");
}

/** A file on its way. */
export function UploadRow({ upload, onDrop }: { upload: Upload; onDrop: () => void }) {
  const { name, status, percent } = upload;
  const failed = status === "failed";
  return (
    <li className={`attachment${failed ? " is-failed" : ""}`}>
      <NavIcon name="paperclip" />
      <span className="attachment-name">{name}</span>
      <small role={failed ? "alert" : "status"}>{uploadStatus(upload)}</small>
      {status === "sending" && <progress max={100} value={percent} aria-hidden="true" />}
      {(failed || status === "waiting") && <RemoveButton name={name} onClick={onDrop} />}
    </li>
  );
}
