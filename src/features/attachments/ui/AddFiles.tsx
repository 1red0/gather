import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";

import { FILE_ACCEPT } from "../model/attachments";

interface FileButtonProps {
  text: string;
  /** What the files are of, read out after the button's text. */
  label: string;
  className: string;
  fromCamera?: boolean;
  onPick: (files: File[]) => void;
}

/**
 * The real file field lies, see-through, over what looks like a button: the
 * tap lands on the field itself. Opening a hidden one from a script is slow
 * or ignored in some iPhone browsers.
 */
const FileButton = ({ text, label, className, fromCamera = false, onPick }: FileButtonProps) => (
  <span className={`${className} file-button${fromCamera ? " take-photo" : ""}`}>
    <NavIcon name={fromCamera ? "photo" : "paperclip"} />
    <span aria-hidden="true">{text}</span>
    <input
      type="file"
      accept={fromCamera ? "image/*" : FILE_ACCEPT}
      multiple={!fromCamera}
      capture={fromCamera ? "environment" : undefined}
      data-camera={fromCamera || undefined}
      aria-label={`${text}: ${label}`}
      // Picking a file isn't typing: it must not count as an unsaved change.
      onInput={(event) => event.stopPropagation()}
      onChange={(event) => {
        event.stopPropagation();
        const picked = [...(event.target.files ?? [])];
        event.target.value = "";
        if (picked.length) onPick(picked);
      }}
    />
  </span>
);

/** Adds files from the device or straight from the camera; small buttons under a payment. */
export function AddFiles({ ofPayment, ...rest }: Pick<FileButtonProps, "label" | "onPick"> & { ofPayment: boolean }) {
  const className = ofPayment ? "link-button" : "button button-secondary";
  return (
    <>
      <div className="attachment-actions">
        <FileButton text={ofPayment ? t("Add receipt") : t("Add files")} className={className} {...rest} />
        <FileButton text={t("Take photo")} className={className} fromCamera {...rest} />
      </div>
      {!ofPayment && (
        <small className="field-hint">
          {t("Contracts, offers and invoices: photos, PDF or Word, up to 8 MB each.")}
        </small>
      )}
    </>
  );
}
