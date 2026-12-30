"use client";

import { useState } from "react";

import { MAX_CHILDREN } from "@/shared/domain/enums";
import { useAction } from "@/shared/hooks/useAction";
import { isNoConnection } from "@/shared/client/connection";
import { failedWith, refusalText } from "@/shared/client/error-text";
import { t } from "@/shared/i18n";

import { bodyOf, startingAnswers, type RsvpAnswers, type RsvpBody } from "../model/rsvp-answers";
import type { RsvpLink } from "../model/rsvp-link";

/** How a link is answered: `send` gives it back as it is after the answer, `reopen` as it is now. */
export interface Post {
  send: (body: RsvpBody) => Promise<RsvpLink>;
  reopen: () => Promise<RsvpLink>;
}

/** What is filled in (from `draft`, when there is one), and sending it. */
export function useSending(
  link: RsvpLink,
  draft: RsvpAnswers | undefined,
  { send, reopen }: Post,
  onSent: (link: RsvpLink) => void,
) {
  const [answers, setAnswers] = useState(() => draft ?? startingAnswers(link));
  /** The link with the answer somebody else gave while this one was written. */
  const [meanwhile, setMeanwhile] = useState<RsvpLink | null>(null);
  const { busy: sending, error, setError, run } = useAction();

  function finish(sent: RsvpLink) {
    setMeanwhile(null);
    onSent(sent);
  }

  async function sendOver(body: RsvpBody, seen: RsvpLink) {
    try {
      finish(await send({ ...body, seen_responded_at: seen.responded_at }));
    } catch (failure) {
      if (isNoConnection(failure))
        throw new Error(
          t(
            "There is no internet, so your answer was NOT sent. It stays filled in here: send it again once you have signal.",
          ),
          { cause: failure },
        );
      if (!failedWith(failure, "rsvpAnsweredMeanwhile")) throw failure;
      setMeanwhile(await reopen());
    }
  }

  async function submit() {
    const body = bodyOf(link, answers);
    if (!body) return;
    const children = body.children_menus.length;
    // The numbers entered for each of the two, added up: they lower them, nobody is dropped for them.
    if (children > MAX_CHILDREN)
      return setError(refusalText({ code: "tooManyChildren", values: { total: children, most: MAX_CHILDREN } }));
    await run(() => sendOver(body, meanwhile ?? link), t("Something went wrong. Please try again."));
  }

  return {
    answers,
    change: (some: Partial<RsvpAnswers>) => setAnswers((current) => ({ ...current, ...some })),
    /** Back to the answer the couple has. */
    startOver: () => {
      setAnswers(startingAnswers(link));
      setError(null);
    },
    sending,
    error,
    submit,
    meanwhile,
    /** The other answer stays, and this one isn't sent. */
    leaveTheirs: () => meanwhile && finish(meanwhile),
  };
}
