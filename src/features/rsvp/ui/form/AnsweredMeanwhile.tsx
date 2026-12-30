import type { ReactNode } from "react";

import { formatDateTime } from "@/shared/client/format";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

import type { RsvpLink } from "../../model/rsvp-link";
import { GivenAnswer } from "./AnswerSent";

/** Someone else with the same link was quicker: their answer, and whether the one just written replaces it. */
export function AnsweredMeanwhile({
  link,
  switches,
  sending,
  error,
  onReplace,
  onLeave,
}: {
  /** The link as it is now, with the other answer. */
  link: RsvpLink;
  switches: ReactNode;
  sending: boolean;
  error: string | null;
  onReplace: () => void;
  onLeave: () => void;
}) {
  return (
    <div className="rsvp-card">
      {switches}
      <h1 tabIndex={-1}>{t("Someone has already answered")}</h1>
      <p className="page-description">
        {t("An answer came on this link on {when}, while you were writing yours. Yours hasn't been sent.", {
          when: formatDateTime(link.responded_at ?? 0),
        })}
      </p>
      <GivenAnswer link={link} title={t("The answer that came")} />
      {link.message && (
        <div className="rsvp-message-sent">
          <p className="rsvp-answer-title">{t("Their message")}:</p>
          <blockquote>{link.message}</blockquote>
        </div>
      )}
      <ErrorMessage error={error} />
      <button className="button button-primary" type="button" disabled={sending} onClick={onLeave}>
        {t("Leave that answer")}
      </button>
      <button
        className="button button-secondary"
        type="button"
        aria-busy={sending}
        disabled={sending}
        onClick={onReplace}
      >
        {sending ? t("Sending...") : t("Replace it with mine")}
      </button>
    </div>
  );
}
