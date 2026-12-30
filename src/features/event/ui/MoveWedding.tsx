"use client";

import { type ReactNode, type SubmitEvent, useId, useState } from "react";

import { formatDate } from "@/shared/client/format";
import type { Ceremony } from "@/shared/domain/enums";
import { useAction } from "@/shared/hooks/useAction";
import { t, tn } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { SmallDialog } from "@/shared/ui/SmallDialog";

import type { MoveChoice, MoveOffer } from "../model/moving-event";

const Choice = ({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) => (
  <label className="form-field checkbox-field">
    <input type="checkbox" checked={checked} onChange={({ target }) => onChange(target.checked)} />
    <span>{children}</span>
  </label>
);

const byHowMuch = (days: number): string =>
  days > 0
    ? tn(days, "The wedding moves {n} day later", "The wedding moves {n} days later")
    : tn(-days, "The wedding moves {n} day earlier", "The wedding moves {n} days earlier");

const ceremonyText = (kind: Ceremony, date: string): string =>
  kind === "church"
    ? t("The religious ceremony moves to {date}", { date })
    : t("The civil ceremony moves to {date}", { date });

/** What goes along with the new date, all of it ticked to begin with. */
function Choices({
  offer,
  choice,
  onChange,
}: {
  offer: MoveOffer;
  choice: MoveChoice;
  onChange: (choice: MoveChoice) => void;
}) {
  const tickCeremony = (kind: Ceremony, ticked: boolean) =>
    onChange({
      ...choice,
      ceremonies: ticked ? [...choice.ceremonies, kind] : choice.ceremonies.filter((one) => one !== kind),
    });
  return (
    <>
      {offer.ceremonies.map(({ kind, date }) => (
        <Choice key={kind} checked={choice.ceremonies.includes(kind)} onChange={(ticked) => tickCeremony(kind, ticked)}>
          {ceremonyText(kind, formatDate(date))}
        </Choice>
      ))}
      {offer.dueDates > 0 && (
        <Choice checked={choice.dueDates} onChange={(dueDates) => onChange({ ...choice, dueDates })}>
          {tn(offer.dueDates, "Also move {n} due date still ahead", "Also move {n} due dates still ahead")}
        </Choice>
      )}
      {offer.answers > 0 && (
        <>
          <Choice checked={choice.askAgain} onChange={(askAgain) => onChange({ ...choice, askAgain })}>
            {tn(offer.answers, "Ask again {n} guest who answered", "Ask again {n} guests who answered")}
          </Choice>
          <small className="field-hint">
            {t(
              "They go back to No reply, and their links say that the date changed. The links stay the same, but only you can let them know.",
            )}
          </small>
        </>
      )}
    </>
  );
}

/** Asked before a new date is saved: what else moves with the wedding. */
export function MoveWedding({
  offer,
  onMove,
  onClose,
}: {
  offer: MoveOffer;
  onMove: (choice: MoveChoice) => Promise<void>;
  onClose: () => void;
}) {
  const { busy, error, run } = useAction();
  const textId = useId();
  const [choice, setChoice] = useState<MoveChoice>({
    ceremonies: offer.ceremonies.map(({ kind }) => kind),
    dueDates: offer.dueDates > 0,
    askAgain: offer.answers > 0,
  });
  const save = (event: SubmitEvent) => {
    event.preventDefault();
    void run(() => onMove(choice), t("Could not save these details."));
  };
  return (
    <SmallDialog title={byHowMuch(offer.days)} describedBy={textId} onClose={onClose}>
      {(close) => (
        <form className="member-form" onSubmit={save}>
          <p className="page-description" id={textId}>
            {t("From {before} to {now}. What else changes with it?", {
              before: formatDate(offer.from),
              now: formatDate(offer.to),
            })}
          </p>
          <Choices offer={offer} choice={choice} onChange={setChoice} />
          <ErrorMessage error={error} />
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>
              {t("Cancel")}
            </button>
            <button className="button button-primary" type="submit" disabled={busy} aria-busy={busy}>
              {t("Move the wedding")}
            </button>
          </div>
        </form>
      )}
    </SmallDialog>
  );
}
