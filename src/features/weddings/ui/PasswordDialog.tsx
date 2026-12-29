"use client";

import { useRef, useState } from "react";

import { t } from "@/shared/i18n";
import { CopyButton } from "@/shared/ui/CopyButton";
import { SmallDialog } from "@/shared/ui/SmallDialog";

/** The one time a temporary password shows, in a message ready to send. */
export function PasswordDialog({
  username,
  password,
  onClose,
}: {
  username: string;
  password: string;
  onClose: () => void;
}) {
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator.share === "function";
  const message = [
    t("Your account for our wedding plan: {url}", { url: window.location.origin }),
    t("Username: {username}", { username }),
    t("Temporary password: {password}", { password }),
    t("You choose your own password when you sign in. This one works for 30 days."),
  ].join("\n");

  async function share() {
    try {
      await navigator.share({ text: message });
    } catch {
      // Closed the share sheet: nothing to do.
    }
  }

  return (
    // Not closed by a tap outside until it was copied: the password is gone after that.
    <SmallDialog title={t("Password for {name}", { name: username })} isDirty={() => !copied} onClose={onClose}>
      {() => (
        <>
          <p>{t("Send this message to them now: the password can't be shown again.")}</p>
          <textarea
            ref={textRef}
            className="link-dialog-url"
            readOnly
            rows={7}
            value={message}
            aria-label={t("Message to send")}
            onFocus={(event) => event.currentTarget.select()}
          />
          <div className="link-dialog-actions">
            {canShare && (
              <button className="button button-secondary" type="button" onClick={share}>
                {t("Send message")}
              </button>
            )}
            <CopyButton text={message} label={t("Copy message")} source={textRef} onCopied={() => setCopied(true)} />
          </div>
        </>
      )}
    </SmallDialog>
  );
}
