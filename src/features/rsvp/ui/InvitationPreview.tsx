"use client";

import dynamic from "next/dynamic";
import { useMemo, useRef, useState, type ReactNode } from "react";

import type { InvitationDesign } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";

import { EMPTY_EVENT } from "@/shared/client/event-details";
import type { InvitationCard } from "../model/invitation-card";
import type { RsvpLink } from "../model/rsvp-link";
import { useModalDialog } from "@/shared/hooks/useModalDialog";

/*
 * The guests' invitations as samples: to pick one in Settings, and to try them on the home page.
 */

const RsvpForm = dynamic(() => import("./RsvpForm").then((module) => module.RsvpForm), { ssr: false });
const Invitation = dynamic(() => import("./Invitation").then((module) => module.Invitation), { ssr: false });

/** Each drawing's name, in English. */
export const INVITATION_NAMES: Record<InvitationDesign, string> = {
  "cats-heart": "Cats in a heart",
  "cats-vine": "Cats and vines",
  "cats-paws": "Cat paws",
  "cats-postcard": "Cats on a postcard",
  wreath: "Heart wreath",
  vines: "Climbing vines",
  meadow: "Meadow",
  "flower-heart": "Flower heart",
  hearts: "Falling hearts",
  envelope: "Sealed envelope",
  "flower-postcard": "Postcard with a wreath",
};

/** Made-up guests, to see it as one person and as two people get it. */
const SAMPLE_GUESTS = { 1: ["Maria Popescu"], 2: ["Maria Popescu", "Mihai Popescu"] } as const;
export type GuestCount = keyof typeof SAMPLE_GUESTS;
/** The words on an invitation, and the wedding's day. */
export type SampleCard = InvitationCard & { date: string | null };

/** GuestCard until the couple writes their own. */
export const SAMPLE_NAMES = "Ana & Mihai";

export function GuestCountSwitch({ count, onPick }: { count: GuestCount; onPick: (count: GuestCount) => void }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={t("See it as sent to")}>
      {([1, 2] as const).map((option) => (
        <button key={option} type="button" role="radio" aria-checked={count === option} onClick={() => onPick(option)}>
          {option === 1 ? t("One guest") : t("Two guests")}
        </button>
      ))}
    </div>
  );
}

/** What a link would answer with, for the preview. */
const sampleOf = ({ date, ...card }: SampleCard, count: GuestCount): RsvpLink => ({
  guests: SAMPLE_GUESTS[count].map((name, index) => ({
    id: index + 1,
    name,
    menu_type: "standard",
    rsvp_status: "pending",
    always_attending: false,
  })),
  responded_at: null,
  answered: false,
  change_deadline: null,
  can_change: true,
  palette: "green",
  card,
  couple: card.names,
  event: { ...EMPTY_EVENT, event_date: date },
  plus_one_allowed: true,
});

/** The small picture of a drawing, in the pickers. */
export const InvitationPicture = ({ card, count }: { card: SampleCard; count: GuestCount }) => (
  <span className="invitation-picture" aria-hidden="true">
    <Invitation still card={{ ...card, guests: [...SAMPLE_GUESTS[count]] }} />
  </span>
);

/** The whole invitation and the form after it, playing as a guest sees it. `children` is what to do next. */
export function InvitationPreview({
  card: { design, names, message, date },
  count,
  startAtForm = false,
  onCount,
  onClose,
  children,
}: {
  card: SampleCard;
  count: GuestCount;
  /** Opens at the form, past the invitation. */
  startAtForm?: boolean | undefined;
  onCount: (count: GuestCount) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { close, dialogProps } = useModalDialog(dialogRef);
  // Each press starts it over, from the invitation or at the form.
  const [start, setStart] = useState({ plays: 0, atForm: startAtForm });
  const begin = (atForm: boolean) => setStart(({ plays }) => ({ plays: plays + 1, atForm }));
  const sample = useMemo(
    () => sampleOf({ design, names, message, date }, count),
    [design, names, message, date, count],
  );
  return (
    <dialog
      ref={dialogRef}
      className="invitation-preview"
      aria-label={t(INVITATION_NAMES[design])}
      onClose={onClose}
      {...dialogProps}
    >
      <div className="invitation-preview-page">
        <div className="rsvp-page">
          <RsvpForm key={`${count}-${start.plays}`} sample={sample} atForm={start.atForm} />
        </div>
      </div>
      <div className="invitation-preview-bar">
        <GuestCountSwitch count={count} onPick={onCount} />
        <button className="button button-quiet" type="button" onClick={() => begin(false)}>
          {t("Play again")}
        </button>
        <button className="button button-quiet" type="button" onClick={() => begin(true)}>
          {t("See the form")}
        </button>
        <button className="button button-secondary" type="button" onClick={close}>
          {t("Close")}
        </button>
        {children}
      </div>
    </dialog>
  );
}
