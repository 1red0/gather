"use client";

import { useId, useRef, type ReactNode } from "react";

import { t } from "@/shared/i18n";

import { useModalDialog } from "@/shared/hooks/useModalDialog";
import { ErrorMessage } from "./ErrorMessage";
import { useAction } from "@/shared/hooks/useAction";

/** A small dialog with a title and ×: a question, or a few fields. It can open over the editor. */
export function SmallDialog({
  title,
  describedBy,
  className = "",
  isDirty,
  onClose,
  children,
}: {
  title: string;
  /** The id of the text to read out with the title. */
  describedBy?: string;
  /** For one that is bigger, or looks different inside. */
  className?: string;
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
      className={`link-dialog ${className}`.trim()}
      aria-labelledby={titleId}
      aria-describedby={describedBy}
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

/** One of the ways to answer a question. */
interface Answer {
  label: string;
  /** For what can't be taken back. */
  danger?: boolean;
  onPick: () => Promise<void>;
}

/** Asks a question that has one or more answers. Closing it changes nothing. */
export function QuestionDialog({
  title,
  children,
  answers,
  keep,
  onClose,
}: {
  title: string;
  children: ReactNode;
  answers: Answer[];
  /** What Cancel says, where "Cancel" could mean the thing itself. */
  keep?: string | undefined;
  onClose: () => void;
}) {
  const { busy, error, run } = useAction();
  const textId = useId();

  return (
    <SmallDialog title={title} describedBy={textId} onClose={onClose}>
      {(close) => (
        <div className="member-form">
          <div className="question-text" id={textId}>
            {children}
          </div>
          <ErrorMessage error={error} />
          <div className={`link-dialog-actions${answers.length > 1 ? " has-choices" : ""}`}>
            <button className="button button-secondary" type="button" data-starts-here onClick={close}>
              {keep ?? t("Cancel")}
            </button>
            {answers.map(({ label, danger, onPick }) => (
              <button
                key={label}
                className={danger ? "button button-secondary discard-button" : "button button-primary"}
                type="button"
                disabled={busy}
                aria-busy={busy}
                onClick={() => run(onPick)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </SmallDialog>
  );
}

/** Asks before something that Undo can't take back. */
export function ConfirmDialog({
  title,
  text,
  action,
  keep,
  danger = false,
  onConfirm,
  onClose,
}: {
  title: string;
  text: string;
  action: string;
  keep?: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  return (
    <QuestionDialog
      title={title}
      answers={[{ label: action, danger, onPick: onConfirm }]}
      keep={keep}
      onClose={onClose}
    >
      <p className="page-description">{text}</p>
    </QuestionDialog>
  );
}
