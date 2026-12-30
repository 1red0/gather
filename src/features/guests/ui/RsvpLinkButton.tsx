import { formatDateTime } from "@/shared/client/format";
import type { Guest } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";

import { rsvpLinkState, type RsvpLinkState } from "../model/rsvp-link-state";

const STATE_TEXT: Record<RsvpLinkState, string> = {
  none: "No link yet",
  sent: "Link created, no online reply",
  replied: "Replied online",
};

function whatItDoes(state: RsvpLinkState, guest: Guest): string {
  if (state === "none") return t("Copy a private link the guest can use to answer");
  if (state === "sent") return t("Link created, no reply yet. Click to copy it again.");
  return t("Replied {when}. Click to copy their RSVP link.", { when: formatDateTime(Number(guest.rsvp_responded_at)) });
}

/** Copies a guest's RSVP link. Coloured by state: grey (no link yet), amber (link created, no reply), green (replied). */
export function RsvpLinkButton({
  guest,
  guests,
  busy,
  onCopy,
}: {
  guest: Guest;
  guests: Guest[];
  busy: boolean;
  onCopy: () => void;
}) {
  const state = rsvpLinkState(guest, guests);
  return (
    <button
      className={`action-button icon-action rsvp-link-action is-${state}`}
      type="button"
      aria-label={`${t("RSVP link")}: ${guest.name}. ${t(STATE_TEXT[state])}`}
      title={whatItDoes(state, guest)}
      aria-busy={busy}
      onClick={onCopy}
    >
      <NavIcon name="link" />
      {state === "replied" && (
        <span className="replied" aria-hidden="true">
          ✓
        </span>
      )}
      <span className="action-text">{t("RSVP link")}</span>
    </button>
  );
}
