import { type ReactNode, useId } from "react";

import { t } from "@/shared/i18n";

import type { Question } from "../../model/rsvp-answers";

/** A question that has to be answered. Sent without it, the form comes back here (`goToQuestion`) and marks it. */
export function Asked({
  question,
  missing,
  className,
  legend,
  legendHidden = false,
  children,
}: {
  question: Question;
  /** The question marked now, if any. */
  missing: Question | null;
  className: string;
  legend: string;
  legendHidden?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const isMissing = missing === question;
  return (
    <fieldset
      className={`${className}${isMissing ? " is-missing" : ""}`}
      data-question={question}
      aria-describedby={isMissing ? id : undefined}
    >
      <legend className={legendHidden ? "visually-hidden" : undefined}>{legend}</legend>
      {isMissing && (
        <small className="field-problem" id={id}>
          {t("We still need your answer here.")}
        </small>
      )}
      {children}
    </fieldset>
  );
}

/** Brings a question to the middle of the screen, ready to be answered. */
export function goToQuestion(form: HTMLFormElement, question: Question): void {
  const place = form.querySelector(`[data-question="${question}"]`);
  place?.scrollIntoView({ block: "center" });
  place?.querySelector("input")?.focus({ preventScroll: true });
}
