"use client";

import { useRef, useState } from "react";

import type { Guest } from "@/shared/domain/records";
import { useFocusInList } from "@/shared/hooks/useFocusPlace";
import { useFreshLoaded } from "@/shared/hooks/useLoaded";
import { t } from "@/shared/i18n";
import { listAll } from "@/shared/client/api";
import { useCanEdit } from "@/shared/ui/PlannerContext";
import { PlannerLink } from "@/shared/ui/PlannerLink";
import { Loading } from "@/shared/ui/Loading";
import { RadioGroup } from "@/shared/ui/RadioGroup";

import { useRsvpLinks, type RsvpLinks } from "../../hooks/useRsvpLinks";
import { INVITATION_STEPS, invitedOf, type InvitationStep, type Invited } from "../../model/invitations";
import { SendInvitationDialog } from "./SendInvitationDialog";

/** How many are listed before asking for all of them. */
const FIRST = 10;

const stepName = (step: InvitationStep): string =>
  ({ to_send: t("To send"), sent: t("Sent"), answered: t("Answered") })[step];

const nobodyThere = (step: InvitationStep): string =>
  ({
    to_send: t("Every guest has their link."),
    sent: t("Nobody is waiting to answer."),
    answered: t("No answers yet."),
  })[step];

function InvitedRow({ invited: { guest, partner, step }, links }: { invited: Invited; links: RsvpLinks }) {
  const canEdit = useCanEdit();
  const names = [guest.name, ...(partner ? [partner.name] : [])].join(", ");
  const label = step === "to_send" ? t("Send") : t("Send again");
  return (
    <li>
      <span>
        <strong>{names}</strong>
        <small>{guest.phone ?? partner?.phone ?? t("No phone number")}</small>
      </span>
      {canEdit && (
        <button
          className="action-button"
          type="button"
          aria-label={`${label}: ${names}`}
          aria-busy={links.opening === guest.id}
          onClick={() => void links.open(guest)}
        >
          {label}
        </button>
      )}
    </li>
  );
}

/** Who still needs their invitation, who has it and who answered, each a tap away from the message to send. */
function SendingLists({ guests, onMade }: { guests: Guest[]; onMade: () => void }) {
  const links = useRsvpLinks(guests, onMade);
  const list = useRef<HTMLUListElement>(null);
  useFocusInList(list);
  const [step, setStep] = useState<InvitationStep>("to_send");
  const [showsAll, setShowsAll] = useState(false);
  const everyone = invitedOf(guests);
  const at = (one: InvitationStep) => everyone.filter((invited) => invited.step === one);
  const there = at(step);
  if (everyone.length === 0)
    return (
      <p>
        {t("There is nobody to invite yet.")} <PlannerLink href="/guests">{t("Add guests to the list")}</PlannerLink>
      </p>
    );
  return (
    <>
      <RadioGroup
        className="segmented"
        aria-label={t("Invitations")}
        chosen={step}
        onPick={setStep}
        options={INVITATION_STEPS.map((one) => ({ value: one, content: `${stepName(one)} (${at(one).length})` }))}
      />
      {there.length === 0 && <p className="cell-muted">{nobodyThere(step)}</p>}
      <ul className="sending-list" ref={list}>
        {(showsAll ? there : there.slice(0, FIRST)).map((invited) => (
          <InvitedRow key={invited.guest.id} invited={invited} links={links} />
        ))}
      </ul>
      {!showsAll && there.length > FIRST && (
        <button className="button button-secondary" type="button" onClick={() => setShowsAll(true)}>
          {t("Show all")}
        </button>
      )}
      {links.shown && <SendInvitationDialog {...links} {...links.shown} onClose={links.close} />}
    </>
  );
}

const loadGuests = () => listAll("guests");

export function InvitationSending() {
  const { data: guests, error, reload } = useFreshLoaded(loadGuests, t("Could not load this list."));
  if (!guests) return <Loading error={error} onRetry={reload} />;
  return <SendingLists guests={guests} onMade={reload} />;
}
