"use client";

import { useId, useRef, type ReactNode } from "react";

import { t } from "@/shared/i18n";

import { useModalDialog } from "@/shared/hooks/useModalDialog";
import { ErrorMessage } from "./ErrorMessage";
import { useAction } from "@/shared/hooks/useAction";

/** A small dialog with a title and ×: a question, or a few fields. It can open over the editor. */
export function SmallDialog({
  title,
  isDirty,
  onClose,
  children,
}: {
  title: string;
  isDirty?: () => boolean;
  onClose: () => void;
  children: (close: () => void) => ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { close, dialogProps } = useModalDialog(dialogRef, isDirty);
  return (
    <dialog
      ref={dialogRef}
      className="link-dialog"
      aria-labelledby={titleId}
      onClose={(event) => {
        // React passes a dialog's close on to the dialog around it, unlike the browser.
        event.stopPropagation();
        onClose();
      }}
      {...dialogProps}
    >
      <div className="dialog-heading">
        <h2 id={titleId}>{title}</h2>
        <button className="icon-button" type="button" aria-label={t("Close dialog")} title={t("Close")} onClick={close}>
          ×
        </button>
      </div>
      {children(close)}
    </dialog>
  );
}

/** Asks before something that Undo can't take back. */
export function ConfirmDialog({
  title,
  text,
  action,
  danger,
  onConfirm,
  onClose,
}: {
  title: string;
  text: string;
  action: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const { busy, error, run } = useAction();

  return (
    <SmallDialog title={title} onClose={onClose}>
      {(close) => (
        <div className="member-form">
          <p className="page-description">{text}</p>
          <ErrorMessage error={error} />
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>
              {t("Cancel")}
            </button>
            <button
              className={danger ? "button button-secondary discard-button" : "button button-primary"}
              type="button"
              disabled={busy}
              aria-busy={busy}
              onClick={() => run(onConfirm)}
            >
              {action}
            </button>
          </div>
        </div>
      )}
    </SmallDialog>
  );
}
