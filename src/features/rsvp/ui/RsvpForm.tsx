"use client";

import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { useCallback, useRef, useState, type ReactNode } from "react";

import { QuickSwitches } from "@/shared/appearance/QuickSwitches";
import { showPalette } from "@/shared/appearance/theme";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

import { linkRequest } from "../hooks/link-request";
import { useSending } from "../hooks/useSending";
import { asIfSent, type RsvpBody } from "../model/rsvp-answers";
import type { RsvpLink } from "../model/rsvp-link";
import { AfterInvitation } from "./form/AfterInvitation";
import { AnswerForm } from "./form/AnswerForm";
import { AnswerSent } from "./form/AnswerSent";
import { TooLate } from "./form/TooLate";

/** Loaded only for a wedding that has an invitation; white like its paper meanwhile. */
const Invitation = dynamic(() => import("./Invitation").then((module) => module.Invitation), { ssr: false });

/**
 * The page a guest opens from their private link to answer the invitation.
 * With `sample` (the preview in Settings) it shows that instead of a link's
 * invitation and sends nothing; `atForm` starts it at the form.
 */
export function RsvpForm({ sample, atForm = false }: { sample?: RsvpLink; atForm?: boolean }) {
  const { token } = useParams<{ token: string }>();
  const open = useCallback(async () => {
    if (sample) return sample;
    const link = await linkRequest(token);
    showPalette(link.palette);
    return link;
  }, [token, sample]);
  const { data: link, setData: setLink, error } = useLoaded(open, t("Something went wrong. Please try again."));

  if (!link)
    return (
      <div className="rsvp-card">
        <QuickSwitches className="card-switches" />
        <p className="eyebrow">{t("YOU'RE INVITED")}</p>
        {error ? <ErrorMessage error={error} /> : <p className="page-description">{t("Opening your invitation…")}</p>}
      </div>
    );
  return (
    <OpenLink
      link={link}
      send={async (body) => (sample ? asIfSent(link, body) : linkRequest(token, body))}
      onSent={setLink}
      isPreview={!!sample}
      atForm={atForm}
    />
  );
}

/** The couple's invitation over the whole screen, with this link's guests on it. */
function InvitationFirst({
  link,
  card,
  onAnswer,
}: {
  link: RsvpLink;
  card: NonNullable<RsvpLink["card"]>;
  onAnswer: () => void;
}) {
  const guests = link.guests.map((guest) => guest.name);
  return (
    <div className="inv-screen">
      <Invitation card={{ ...card, guests, date: link.event?.event_date ?? null }} onAnswer={onAnswer} />
    </div>
  );
}

/** The form, the answer already given, or that it is too late for one. */
function Answer({
  link,
  switches,
  form,
  editing,
  setEditing,
  submit,
}: {
  link: RsvpLink;
  switches: ReactNode;
  form: Omit<ReturnType<typeof useSending>, "submit">;
  editing: boolean;
  setEditing: (editing: boolean) => void;
  submit: () => Promise<void>;
}) {
  if (!link.answered && !link.can_change) return <TooLate link={link} switches={switches} />;
  if (!editing) return <AnswerSent link={link} switches={switches} onChange={() => setEditing(true)} />;
  return (
    <AnswerForm
      link={link}
      switches={switches}
      {...form}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      onKeep={() => setEditing(false)}
    />
  );
}

/** The invitation first, when there is one; then the form, or the answer already given. */
function OpenLink({
  link,
  send,
  onSent,
  isPreview,
  atForm,
}: {
  link: RsvpLink;
  send: (body: RsvpBody) => Promise<RsvpLink>;
  onSent: (link: RsvpLink) => void;
  isPreview: boolean;
  atForm: boolean;
}) {
  // Past the deadline the link only shows the answer; nothing to fill in.
  const toAnswer = !link.answered && link.can_change;
  // Guests who already answered see their answer first, and edit on request.
  const [editing, setEditing] = useState(toAnswer);
  // The couple's invitation comes before the form, until the guest goes on to answer.
  const [atInvitation, setAtInvitation] = useState(!!link.card && toAnswer && !atForm);
  const page = useRef<HTMLDivElement>(null);
  const { submit, ...form } = useSending(link, send, (sent) => {
    onSent(sent);
    setEditing(false);
    // The thank-you card is short: show it from the top, not half scrolled.
    if (isPreview) page.current?.scrollIntoView({ behavior: "smooth" });
    else window.scrollTo({ top: 0, behavior: "smooth" });
  });

  /** From the invitation to the form: from its top, with the keyboard there too. */
  function goToForm() {
    setAtInvitation(false);
    requestAnimationFrame(() => {
      if (!isPreview) window.scrollTo({ top: 0 });
      page.current?.focus({ preventScroll: true });
    });
  }

  if (atInvitation && link.card) return <InvitationFirst link={link} card={link.card} onAnswer={goToForm} />;

  const answer = (
    <Answer
      link={link}
      switches={!isPreview && <QuickSwitches className="card-switches" />}
      form={form}
      editing={editing}
      setEditing={setEditing}
      submit={submit}
    />
  );
  if (!link.card) return answer;
  return (
    <AfterInvitation design={link.card.design} page={page} onAgain={editing ? () => setAtInvitation(true) : undefined}>
      {answer}
    </AfterInvitation>
  );
}
