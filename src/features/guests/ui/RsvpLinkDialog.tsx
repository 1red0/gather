"use client";

import { useRef } from "react";

import { t } from "@/shared/i18n";

import { CopyButton } from "@/shared/ui/CopyButton";
import { useModalDialog } from "@/shared/hooks/useModalDialog";

/**
 * Shows a guest's RSVP link when the browser would not copy it on its own
 * (iPhone Safari only lets a page copy straight from a tap, not after the link
 * has been fetched). Here the link is already known, so Copy and Share work.
 */
export function RsvpLinkDialog({ name, url, onClose }: { name: string; url: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const { close, dialogProps } = useModalDialog(dialogRef);

  async function share() {
    try {
      await navigator.share({ title: t("RSVP link for {name}:", { name }), url });
    } catch {
      // Closed the share sheet: nothing to do.
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="link-dialog"
      aria-labelledby="link-dialog-title"
      onClose={onClose}
      {...dialogProps}
    >
      <div className="dialog-heading">
        <h2 id="link-dialog-title">{t("RSVP link for {name}:", { name })}</h2>
        <button className="icon-button" type="button" aria-label={t("Close dialog")} title={t("Close")} onClick={close}>
          ×
        </button>
      </div>
      <input
        ref={inputRef}
        className="link-dialog-url"
        type="text"
        readOnly
        value={url}
        aria-label={t("RSVP link")}
        onFocus={(event) => event.currentTarget.select()}
      />
      <div className="link-dialog-actions">
        {canShare && (
          <button className="button button-secondary" type="button" onClick={share}>
            {t("Send link")}
          </button>
        )}
        <CopyButton text={url} label={t("Copy link")} source={inputRef} />
      </div>
    </dialog>
  );
}
