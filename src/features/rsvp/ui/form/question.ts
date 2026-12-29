import type { RsvpAnswers } from "../../model/rsvp-answers";
import type { RsvpLink } from "../../model/rsvp-link";

/** What every question of the form gets: the link, the answers so far, and a way to change some of them. */
export interface QuestionProps {
  link: RsvpLink;
  answers: RsvpAnswers;
  change: (answers: Partial<RsvpAnswers>) => void;
}
