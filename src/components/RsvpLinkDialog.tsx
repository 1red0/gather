"use client";

import { useEffect, useRef, useState } from "react";

import { t } from "@/lib/i18n";

/**
 * Copies text right away, inside the tap that called it. Falls back to the old
 * select-and-copy command for browsers without the Clipboard API.
 */
export async function copyText(text: string, input?: HTMLInputElement | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (!input) return false;
    input.focus();
    input.setSelectionRange(0, text.length);
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    }
  }
}

/**
 * Shows a guest's RSVP link when the browser would not copy it on its own
 * (iPhone Safari only lets a page copy straight from a tap, not after the link
 * has been fetched). Here the link is already known, so Copy and Share work.
 */
export function RsvpLinkDialog({ name, url, onClose }: { name: string; url: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  async function copy() {
    setCopied(await copyText(url, inputRef.current));
  }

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
      onClick={(event) => {
        if (event.target === dialogRef.current) dialogRef.current.close();
      }}
    >
      <div className="dialog-heading">
        <h2 id="link-dialog-title">{t("RSVP link for {name}:", { name })}</h2>
        <button className="icon-button" type="button" aria-label={t("Close dialog")} title={t("Close")} onClick={() => dialogRef.current?.close()}>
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
        <button className="button button-primary" type="button" onClick={copy}>
          {copied ? t("Copied") : t("Copy link")}
        </button>
      </div>
    </dialog>
  );
}
