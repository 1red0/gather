import { type ReactNode, type SubmitEvent, useState } from "react";

import { formatDate, todayIso } from "@/shared/client/format";
import { MAX_RSVP_MESSAGE_LENGTH } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

import { firstMissing, mayPart, whatFollows } from "../../model/rsvp-answers";
import { ceremoniesOf } from "../../model/rsvp-link";
import { goToQuestion } from "./Asked";
import { ChildrenQuestion } from "./ChildrenQuestion";
import { MenuQuestion } from "./MenuQuestion";
import { DateChanged } from "./DateChanged";
import { Places } from "./Places";
import { PlusOneQuestion } from "./PlusOneQuestion";
import type { QuestionProps } from "./question";
import { WhoInvites } from "./WhoInvites";
import { ComesQuestion, WhereQuestion } from "./WhereQuestion";
import { WhoQuestion } from "./WhoQuestion";
import { dearGuests } from "./words";

/** With ceremonies on the invitation, a plus-one and children come along to each; who goes elsewhere can say so. */
function WhoeverComesWithYou({ link, answers }: QuestionProps) {
  const apart = mayPart(link, answers);
  const others = whatFollows(link, answers).offerPlusOne || answers.bringsChildren === "yes";
  if (ceremoniesOf(link).length === 0 || !(others || apart)) return null;
  return (
    <p className="field-hint rsvp-follow-hint">
      {others && t("Whoever comes with you joins you everywhere you said yes.")}{" "}
      {apart && t("If someone only goes to one of the places, tell us in the message below.")}
    </p>
  );
}

/**
 * Where and when, and whether they come. With several places the answer comes
 * first, so that nobody has to look for it under all of them.
 */
function PlacesAndAnswer(props: QuestionProps) {
  const { link, answers } = props;
  const { always, askWhere } = whatFollows(link, answers);
  const places = <Places link={link} />;
  if (always) return places;
  if (ceremoniesOf(link).length === 0)
    return (
      <>
        {places}
        <ComesQuestion {...props} />
      </>
    );
  return (
    <>
      <ComesQuestion {...props} />
      {answers.comes !== "no" && places}
      {askWhere && <WhereQuestion {...props} />}
    </>
  );
}

/** The questions, each shown once the ones before it make it matter. */
function Questions(props: QuestionProps) {
  const { link, answers } = props;
  const { toParty, who, askWho, offerPlusOne } = whatFollows(link, answers);
  const someone = who.length > 0;
  return (
    <>
      <PlacesAndAnswer {...props} />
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
}: Omit<QuestionProps, "missing"> & {
  switches: ReactNode;
  sending: boolean;
  error: string | null;
  onSubmit: () => void;
  /** Back to the answer they already gave. */
  onKeep: () => void;
}) {
  const { link, answers, change } = question;
  const deadline = link.change_deadline;
  const [tried, setTried] = useState(false);
  const missing = firstMissing(link, answers);

  function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!missing) return onSubmit();
    setTried(true);
    goToQuestion(event.currentTarget, missing);
  }

  return (
    <form className="rsvp-card" noValidate onSubmit={send}>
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
      <Questions {...question} missing={tried ? missing : null} />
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
      <button className="button button-primary rsvp-submit" type="submit" aria-busy={sending} disabled={sending}>
        {sending ? t("Sending...") : t("Send my answer")}
      </button>
      {tried && missing && <p className="field-hint">{t("One answer is still missing: it is marked in red above.")}</p>}
      {link.answered && (
        <button className="button button-quiet" type="button" onClick={onKeep}>
          {t("Keep my answer")}
        </button>
      )}
    </form>
  );
}
