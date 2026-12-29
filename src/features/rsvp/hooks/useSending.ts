"use client";

import { useState } from "react";

import { MAX_CHILDREN } from "@/shared/domain/enums";
import { useAction } from "@/shared/hooks/useAction";
import { refusalText } from "@/shared/client/error-text";
import { t } from "@/shared/i18n";

import { bodyOf, startingAnswers, type RsvpAnswers, type RsvpBody } from "../model/rsvp-answers";
import type { RsvpLink } from "../model/rsvp-link";

/** What is filled in, and sending it. `send` gives back the link as it is after the answer. */
export function useSending(
  link: RsvpLink,
  send: (body: RsvpBody) => Promise<RsvpLink>,
  onSent: (link: RsvpLink) => void,
) {
  const [answers, setAnswers] = useState(() => startingAnswers(link));
  const { busy: sending, error, setError, run } = useAction();
  const change = (some: Partial<RsvpAnswers>) => setAnswers((current) => ({ ...current, ...some }));

  async function submit() {
    const body = bodyOf(link, answers);
    if (!body) return;
    const children = body.children_menus.length;
    // The numbers entered for each of the two, added up: they lower them, nobody is dropped for them.
    if (children > MAX_CHILDREN)
      return setError(refusalText({ code: "tooManyChildren", values: { total: children, most: MAX_CHILDREN } }));
    await run(async () => {
      const sent = await send(body);
      change({ party: body.status });
      onSent(sent);
    }, t("Something went wrong. Please try again."));
  }
  return { answers, change, sending, error, submit };
}
