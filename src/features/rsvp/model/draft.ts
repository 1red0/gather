import type { RsvpAnswers } from "./rsvp-answers";
import type { RsvpLink } from "./rsvp-link";

/** An answer that is being written, and the link as it was when that began. */
export interface Draft {
  token: string;
  link: RsvpLink;
  answers: RsvpAnswers;
}

let current: Draft | null = null;

/**
 * Remembers what is being written while the page is drawn anew in another
 * language. Only in memory: nothing about a guest is stored in the browser.
 */
export const keepDraft = (draft: Draft | null): void => {
  current = draft;
};

/** What was being written on this link. */
export const draftOf = (token: string): Draft | null => (current?.token === token ? current : null);
