"use client";

import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { LanguageSwitch } from "@/shared/appearance/Language";
import { QuickSwitches } from "@/shared/appearance/QuickSwitches";
import { showPalette } from "@/shared/appearance/theme";
import { failedWith } from "@/shared/client/error-text";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { t } from "@/shared/i18n";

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
import { CouldNotOpen, NoSuchLink, NoWedding } from "./form/LinkProblem";
import { TooLate } from "./form/TooLate";

/** Loaded only for a wedding that has an invitation; white like its paper meanwhile. */
const Invitation = dynamic(() => import("./Invitation").then((module) => module.Invitation), { ssr: false });

/** The link's invitation; null when there is none behind it. */
async function invitationOf(token: string): Promise<{ link: RsvpLink | null; cancelled?: true }> {
  try {
    const link = await linkRequest(token);
    showPalette(link.palette);
    return { link };
  } catch (failure) {
    if (failedWith(failure, "rsvpLinkNotValid")) return { link: null };
    if (failedWith(failure, "weddingNotHappening")) return { link: null, cancelled: true };
    throw failure;
  }
}

/**
 * The page a guest opens from their private link to answer the invitation.
 * With `sample` (the preview in Settings) it shows that instead of a link's
 * invitation and sends nothing; `atForm` starts it at the form.
 */
export function RsvpForm({ sample, atForm = false }: { sample?: RsvpLink; atForm?: boolean }) {
  const { token } = useParams<{ token: string }>();
  const open = useCallback(async (): ReturnType<typeof invitationOf> => {
    if (sample) return { link: sample };
    // The page starts afresh in another language: they go on where they were.
    const draft = draftOf(token);
    return draft ? { link: draft.link } : invitationOf(token);
  }, [token, sample]);
  const {
    data: found,
    setData: setFound,
    error,
    reload,
  } = useLoaded(open, t("Something went wrong. Please try again."));

  if (!found && error) return <CouldNotOpen error={error} onRetry={reload} />;
  if (!found)
    return (
      <div className="rsvp-card">
        <QuickSwitches className="card-switches" />
        <p className="eyebrow">{t("YOU'RE INVITED")}</p>
        <p className="page-description">{t("Opening your invitation…")}</p>
      </div>
    );
  const { link, cancelled } = found;
  if (cancelled) return <NoWedding />;
  if (!link) return <NoSuchLink />;
  return (
    <OpenLink
      link={link}
      token={sample ? null : token}
      post={{
        send: async (body) => (sample ? asIfSent(link, body) : linkRequest(token, body)),
        reopen: () => linkRequest(token),
      }}
      onSent={(sent) => setFound({ link: sent })}
      atForm={atForm}
    />
  );
}

/** The couple's invitation over the whole screen, with this link's guests on it. */
function InvitationFirst({
  link,
  card,
  isPreview,
  onAnswer,
}: {
  link: RsvpLink;
  card: NonNullable<RsvpLink["card"]>;
  isPreview: boolean;
  onAnswer: () => void;
}) {
  const guests = link.guests.map((guest) => guest.name);
  return (
    <div className="inv-screen">
      {!isPreview && <LanguageSwitch />}
      <Invitation
        card={{ ...card, guests, date: link.event?.event_date ?? null, answered: link.answered }}
        onAnswer={onAnswer}
      />
    </div>
  );
}

/** Nobody answered yet, and it isn't too late. */
const canAnswer = (link: RsvpLink) => !link.answered && link.can_change;

/** They haven't answered here themselves: an answer the couple noted for them doesn't take the invitation away. */
const opensAtInvitation = (link: RsvpLink) => link.can_change && (!link.answered || !!link.answered_by_couple);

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
      onSubmit={() => void submit()}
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
  const { atInvitation, toForm, toInvitation } = useInvitationStep(opensAtInvitation(link) && !atForm, isPreview);
  const card = cardOf(link, editing, form.meanwhile);
  const page = useFromTheTop(link.card && atInvitation ? "invitation" : card, isPreview);

  if (atInvitation && link.card)
    return <InvitationFirst link={link} card={link.card} isPreview={isPreview} onAnswer={toForm} />;
  return (
    <AfterInvitation design={link.card?.design} page={page} onAgain={link.card ? toInvitation : undefined}>
      <Answer link={link} card={card} isPreview={isPreview} form={form} setEditing={setEditing} />
    </AfterInvitation>
  );
}
