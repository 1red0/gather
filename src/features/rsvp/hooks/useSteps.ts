"use client";

import { useEffect, useRef, useState } from "react";

/** Marks the form's own entry in the browser's history, which comes after the invitation's. */
const AT_FORM = "rsvpForm";
const isAtForm = (state: unknown): boolean => !!(state as Record<string, unknown> | null)?.[AT_FORM];

/**
 * The invitation, then the form. The form is a step of its own for the phone's
 * Back button, which returns to the invitation instead of leaving the page.
 * A preview (`isPreview`) leaves the browser's history alone.
 */
export function useInvitationStep(startsAtInvitation: boolean, isPreview: boolean) {
  const [atInvitation, setAtInvitation] = useState(
    () => startsAtInvitation && (isPreview || !isAtForm(window.history.state)),
  );

  useEffect(() => {
    if (isPreview) return;
    const follow = ({ state }: PopStateEvent) => setAtInvitation(!isAtForm(state));
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  }, [isPreview]);

  return {
    atInvitation,
    toForm: () => {
      setAtInvitation(false);
      if (!isPreview && !isAtForm(window.history.state)) window.history.pushState({ [AT_FORM]: true }, "");
    },
    toInvitation: () => {
      if (!isPreview && isAtForm(window.history.state)) window.history.back();
      else setAtInvitation(true);
    },
  };
}

/**
 * Shows each new card from its top, with the focus on its title: a screen
 * reader then says it, such as the thanks for an answer.
 */
export function useFromTheTop(card: string, isPreview: boolean) {
  const page = useRef<HTMLDivElement>(null);
  const shown = useRef(card);
  useEffect(() => {
    if (shown.current === card) return;
    shown.current = card;
    if (isPreview) page.current?.scrollIntoView();
    else window.scrollTo({ top: 0 });
    page.current?.querySelector("h1")?.focus({ preventScroll: true });
  }, [card, isPreview]);
  return page;
}
