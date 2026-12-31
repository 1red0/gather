"use client";

import { useRef, type SubmitEvent } from "react";

import { DiscardQuestion } from "@/features/records/ui/editor/EditorActions";
import type { Guest } from "@/shared/domain/records";
import { useModalDialog } from "@/shared/hooks/useModalDialog";
import { t, tn } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

import { useGuestImport, type GuestImport, type OnImported } from "../../hooks/useGuestImport";
import { PasteStep } from "./PasteStep";
import { PreviewStep } from "./PreviewStep";

/** Goes on to the preview, then adds the guests. */
function Actions({ list, onCancel }: { list: GuestImport; onCancel: () => void }) {
  const { busy, error, isRead, people, backToText } = list;
  const adds = people > 0 ? tn(people, "Add {n} guest", "Add {n} guests") : t("Add guests");
  return (
    <div className="dialog-actions">
      <ErrorMessage error={error} />
      <button className="button button-quiet" type="button" onClick={isRead ? backToText : onCancel}>
        {isRead ? t("Back to the list") : t("Cancel")}
      </button>
      <button
        className="button button-primary"
        type="submit"
        disabled={busy || (isRead && people === 0)}
        aria-busy={busy}
      >
        {isRead ? adds : t("See the guests")}
      </button>
    </div>
  );
}

/** Adds many guests at once, from a pasted list or a CSV file, after showing how it was understood. */
export function ImportGuestsDialog({
  guests,
  onImported,
  onClose,
}: {
  /** Those on the list already. */
  guests: Guest[];
  onImported: OnImported;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const list = useGuestImport(guests, onImported);
  const { close, dismiss, dialogProps, askedToDiscard, keepEditing } = useModalDialog(
    ref,
    () => list.text.trim() !== "",
  );

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    void (list.isRead ? list.add() : list.lookOver()).then(() => ref.current?.scrollTo({ top: 0 }));
  }

  return (
    <dialog ref={ref} className="editor-dialog" aria-labelledby="import-title" onClose={onClose} {...dialogProps}>
      <form onSubmit={onSubmit}>
        <div className="dialog-heading">
          <div>
            <p className="eyebrow">{t("Guest list")}</p>
            <h2 id="import-title">{t("Import a list")}</h2>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label={t("Close dialog")}
            title={t("Close")}
            onClick={dismiss}
          >
            ×
          </button>
        </div>
        {list.isRead ? <PreviewStep list={list} /> : <PasteStep list={list} />}
        {askedToDiscard ? (
          <div className="dialog-actions is-asking">
            <DiscardQuestion onClose={close} onKeepEditing={keepEditing} />
          </div>
        ) : (
          <Actions list={list} onCancel={close} />
        )}
      </form>
    </dialog>
  );
}
