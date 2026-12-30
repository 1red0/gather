import type { ReactNode, SubmitEvent } from "react";

import { formatDate, todayIso } from "@/shared/client/format";
import { MAX_RSVP_MESSAGE_LENGTH } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

import { isComplete, whatFollows } from "../../model/rsvp-answers";
import { ceremoniesOf } from "../../model/rsvp-link";
import { ChildrenQuestion } from "./ChildrenQuestion";
import { MenuQuestion } from "./MenuQuestion";
import { DateChanged } from "./DateChanged";
import { Places } from "./Places";
import { PlusOneQuestion } from "./PlusOneQuestion";
import type { QuestionProps } from "./question";
import { WhoInvites } from "./WhoInvites";
import { WhereQuestion } from "./WhereQuestion";
import { WhoQuestion } from "./WhoQuestion";
import { dearGuests } from "./words";

/** With ceremonies on the invitation, a plus-one and children come along to each. */
function WhoeverComesWithYou({ link, answers }: QuestionProps) {
  const others = whatFollows(link, answers).offerPlusOne || answers.bringsChildren === "yes";
  if (!others || ceremoniesOf(link).length === 0) return null;
  return (
    <p className="field-hint rsvp-follow-hint">{t("Whoever comes with you joins you everywhere you said yes.")}</p>
  );
}

/** The questions, each shown once the ones before it make it matter. */
function Questions(props: QuestionProps) {
  const { link, answers } = props;
  const { always, toParty, who, askWho, offerPlusOne } = whatFollows(link, answers);
  const someone = who.length > 0;
  return (
    <>
      {!always && <WhereQuestion {...props} />}
      {askWho && <WhoQuestion {...props} />}
      {toParty && someone && <MenuQuestion {...props} who={who} />}
      {offerPlusOne && <PlusOneQuestion {...props} guestId={who[0]} withMenu={toParty} />}
      {someone && <ChildrenQuestion {...props} withMenus={toParty} />}
      {someone && <WhoeverComesWithYou {...props} />}
    </>
  );
}

/** The form a guest fills in to answer, or to change their answer. */
export function AnswerForm({
  switches,
  sending,
  error,
  onSubmit,
  onKeep,
  ...question
}: QuestionProps & {
  switches: ReactNode;
  sending: boolean;
  error: string | null;
  onSubmit: (event: SubmitEvent) => void;
  /** Back to the answer they already gave. */
  onKeep: () => void;
}) {
  const { link, answers, change } = question;
  const deadline = link.change_deadline;
  return (
    <form className="rsvp-card" onSubmit={onSubmit}>
      {switches}
      <WhoInvites link={link} />
      <h1 tabIndex={-1}>{dearGuests(link)}</h1>
      <p className="page-description">
        {link.answered ? t("You have already answered; you can change it here.") : t("Will you celebrate with us?")}
      </p>
      {deadline && todayIso() <= deadline && (
        <p className="rsvp-deadline">{t("You can respond until {date}.", { date: formatDate(deadline) })}</p>
      )}
      <DateChanged link={link} />
      <Places link={link} />
      <Questions {...question} />
      {/* Always shown: guests can leave a message whatever (and in whichever order) they answer. */}
      <label className="form-field rsvp-message">
        <span>{t("A message for the couple (optional)")}</span>
        <textarea
          name="message"
          rows={3}
          maxLength={MAX_RSVP_MESSAGE_LENGTH}
          value={answers.message}
          onChange={(event) => change({ message: event.target.value })}
          placeholder={t("Wishes, a question, anything you'd like us to know")}
        />
      </label>
      <ErrorMessage error={error} />
      <button
        className="button button-primary rsvp-submit"
        type="submit"
        aria-busy={sending}
        disabled={sending || !isComplete(link, answers)}
      >
        {sending ? t("Sending...") : t("Send my answer")}
      </button>
      {link.answered && (
        <button className="button button-quiet" type="button" onClick={onKeep}>
          {t("Keep my answer")}
        </button>
      )}
    </form>
  );
}
