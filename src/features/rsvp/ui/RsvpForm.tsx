"use client";

import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { QuickSwitches } from "@/shared/appearance/QuickSwitches";
import { showPalette } from "@/shared/appearance/theme";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

import { linkRequest } from "../hooks/link-request";
import { useSending, type Post } from "../hooks/useSending";
import { useFromTheTop, useInvitationStep } from "../hooks/useSteps";
import { draftOf, keepDraft } from "../model/draft";
import { asIfSent } from "../model/rsvp-answers";
import type { RsvpLink } from "../model/rsvp-link";
import { AfterInvitation } from "./form/AfterInvitation";
import { AnsweredMeanwhile } from "./form/AnsweredMeanwhile";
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
    // The page starts afresh in another language: they go on where they were.
    const draft = draftOf(token);
    if (draft) return draft.link;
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
      token={sample ? null : token}
      post={{
        send: async (body) => (sample ? asIfSent(link, body) : linkRequest(token, body)),
        reopen: () => linkRequest(token),
      }}
      onSent={setLink}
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

/** Nobody answered yet, and it isn't too late. */
const canAnswer = (link: RsvpLink) => !link.answered && link.can_change;

type Card = "form" | "meanwhile" | "answer" | "late";

/** What there is to see past the invitation. */
function cardOf(link: RsvpLink, editing: boolean, meanwhile: RsvpLink | null): Card {
  if (!link.answered && !link.can_change) return "late";
  if (!editing) return "answer";
  return meanwhile ? "meanwhile" : "form";
}

/** The form, the answer already given, somebody else's, or that it is too late for one. */
function Answer({
  link,
  card,
  isPreview,
  form: { meanwhile, submit, startOver, leaveTheirs, ...form },
  setEditing,
}: {
  link: RsvpLink;
  card: Card;
  isPreview: boolean;
  form: ReturnType<typeof useSending>;
  setEditing: (editing: boolean) => void;
}) {
  const switches = !isPreview && <QuickSwitches className="card-switches" />;
  if (card === "late") return <TooLate link={link} switches={switches} />;
  if (card === "meanwhile" && meanwhile)
    return (
      <AnsweredMeanwhile
        link={meanwhile}
        switches={switches}
        sending={form.sending}
        error={form.error}
        onReplace={() => void submit()}
        onLeave={leaveTheirs}
      />
    );
  if (card === "answer")
    return (
      <AnswerSent
        link={link}
        switches={switches}
        onChange={() => {
          startOver();
          setEditing(true);
        }}
      />
    );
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

/** The answer being given on an open link: written, sent, changed again. */
function useAnswer(link: RsvpLink, token: string | null, post: Post, onSent: (link: RsvpLink) => void) {
  const [draft] = useState(() => (token === null ? null : draftOf(token)));
  // Guests who already answered see their answer first, and edit on request.
  const [editing, setEditing] = useState(canAnswer(link) || !!draft);
  const form = useSending(link, draft?.answers, post, (sent) => {
    onSent(sent);
    setEditing(false);
  });
  const { answers } = form;
  useEffect(() => {
    if (token !== null) keepDraft(editing ? { token, link, answers } : null);
  }, [token, editing, link, answers]);
  return { form, editing, setEditing };
}

/** The invitation first, when there is one; then the form, or the answer already given. */
function OpenLink({
  link,
  token,
  post,
  onSent,
  atForm,
}: {
  link: RsvpLink;
  /** Null in a preview. */
  token: string | null;
  post: Post;
  onSent: (link: RsvpLink) => void;
  atForm: boolean;
}) {
  const isPreview = token === null;
  const { form, editing, setEditing } = useAnswer(link, token, post, onSent);
  // The couple's invitation comes before the form, until the guest goes on to answer.
  const { atInvitation, toForm, toInvitation } = useInvitationStep(canAnswer(link) && !atForm, isPreview);
  const card = cardOf(link, editing, form.meanwhile);
  const page = useFromTheTop(link.card && atInvitation ? "invitation" : card, isPreview);

  if (atInvitation && link.card) return <InvitationFirst link={link} card={link.card} onAnswer={toForm} />;
  return (
    <AfterInvitation design={link.card?.design} page={page} onAgain={link.card && editing ? toInvitation : undefined}>
      <Answer link={link} card={card} isPreview={isPreview} form={form} setEditing={setEditing} />
    </AfterInvitation>
  );
}
