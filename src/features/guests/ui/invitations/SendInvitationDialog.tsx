"use client";

import { useRef, useState } from "react";

import { useModalDialog } from "@/shared/hooks/useModalDialog";
import { currentLang, t, type Lang } from "@/shared/i18n";
import { CopyButton } from "@/shared/ui/CopyButton";
import { PlannerLink } from "@/shared/ui/PlannerLink";
import { RadioGroup } from "@/shared/ui/RadioGroup";

import type { Missing, RsvpLinks } from "../../hooks/useRsvpLinks";
import { hasChat, messageFor, patternOf, whatsAppUrl } from "../../model/invitation-message";

/** What guests won't find on their link yet, and where to fill it in. */
function MissingNotice({ missing }: { missing: Missing }) {
  if (!missing) return null;
  const isEvent = missing === "event";
  return (
    <p className={`inline-notice${isEvent ? "" : " is-quiet"}`}>
      {isEvent
        ? t("The date or the place of the party is still missing; guests won't find it on their link.")
        : t("You haven't picked an invitation yet, so links open straight at the answer form.")}{" "}
      <PlannerLink href={isEvent ? "/event" : "/invitation"}>
        {isEvent ? t("Fill it in") : t("Pick an invitation")}
      </PlannerLink>
    </p>
  );
}

/** The phone's own list of apps to send with; nothing on browsers without one. */
function ShareButton({ text, onShared }: { text: string; onShared: () => void }) {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") return null;
  const share = async () => {
    try {
      await navigator.share({ text });
      onShared();
    } catch {
      // Closed the share sheet: nothing to do.
    }
  };
  return (
    <button className="button button-secondary" type="button" onClick={share}>
      {t("Send another way")}
    </button>
  );
}

type SendInvitationDialogProps = Pick<RsvpLinks, "patterns" | "keepPattern" | "markSent"> &
  NonNullable<RsvpLinks["shown"]> & { onClose: () => void };

/**
 * A guest's link in a message that is ready to send, to change or to copy. The
 * link is already here when it opens, so copying works from the tap itself,
 * the only moment an iPhone allows it.
 */
export function SendInvitationDialog({
  to,
  couple,
  missing,
  patterns,
  keepPattern,
  markSent,
  onClose,
}: SendInvitationDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const { close, dialogProps } = useModalDialog(dialog);
  const usual = (lang: Lang) => messageFor(to, lang, { couple, pattern: patterns[lang] });
  const [lang, setLang] = useState(currentLang);
  const [message, setMessage] = useState(() => usual(lang));

  /** Sent or copied: what was changed in it is there for the next guest too. */
  function keep() {
    const pattern = patternOf(message, to, lang);
    if (pattern !== null && message !== usual(lang)) keepPattern(lang, pattern);
  }
  function sent() {
    keep();
    void markSent();
  }
  function pickLang(picked: Lang) {
    keep();
    setLang(picked);
    setMessage(usual(picked));
  }

  return (
    <dialog
      ref={dialog}
      className="link-dialog"
      aria-labelledby="send-invitation-title"
      onClose={onClose}
      {...dialogProps}
    >
      <div className="dialog-heading">
        <h2 id="send-invitation-title">{t("Invitation for {names}", { names: to.names.join(", ") })}</h2>
        <button className="icon-button" type="button" aria-label={t("Close dialog")} title={t("Close")} onClick={close}>
          ×
        </button>
      </div>
      <div className="send-invitation">
        <MissingNotice missing={missing} />
        <RadioGroup
          className="segmented"
          aria-label={t("Language of the message")}
          chosen={lang}
          onPick={pickLang}
          options={[
            { value: "ro", content: "Română" },
            { value: "en", content: "English" },
          ]}
        />
        <label className="form-field">
          <span>{t("Message")}</span>
          <textarea
            ref={field}
            rows={8}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            onCopy={sent}
          />
          <small className="field-hint">
            {hasChat(to)
              ? t("Change it as you like. Nothing is sent until you press Send in WhatsApp.")
              : t("There is no phone number WhatsApp knows for them on the list: you pick the chat there.")}
          </small>
        </label>
        <div className="link-dialog-actions has-choices">
          <ShareButton text={message} onShared={sent} />
          <CopyButton text={to.url} label={t("Copy only the link")} onCopied={() => void markSent()} quiet />
          <CopyButton text={message} label={t("Copy message")} source={field} onCopied={sent} quiet />
          <a
            className="button button-primary"
            href={whatsAppUrl(to, message)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={sent}
          >
            {t("Send on WhatsApp")}
          </a>
        </div>
      </div>
    </dialog>
  );
}
