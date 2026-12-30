"use client";

import type { CSSProperties } from "react";

import { watercolour } from "@/shared/appearance/invitation-art";
import { t } from "@/shared/i18n";

import type { GuestCard } from "../../model/invitation-card";
import { vars } from "../art/growth";
import { drawingOf } from "./drawings";
import { settle } from "./motion";
import { invite } from "./words";

/** The guest's way on to the form; only its looks in a preview. */
export const Answer = ({
  card: { answered },
  start,
  onAnswer,
}: {
  card: GuestCard;
  start: number;
  onAnswer?: (() => void) | undefined;
}) =>
  onAnswer ? (
    <button
      className="button button-primary inv-answer inv-fade"
      type="button"
      style={vars({ "--d": start })}
      // Reached with the keyboard before its turn: it shows at once.
      onFocus={(event) => settle(event.currentTarget)}
      onClick={onAnswer}
    >
      {answered ? t("See your answer") : t("Answer the invitation")}
    </button>
  ) : (
    <span className="button button-primary inv-answer inv-fade" style={vars({ "--d": start })}>
      {t("Answer the invitation")}
    </span>
  );

export function Opened({
  card,
  start,
  still,
  onAnswer,
}: {
  card: GuestCard;
  start: number;
  still?: boolean | undefined;
  onAnswer?: (() => void) | undefined;
}) {
  const { drawing, done, className = "" } = drawingOf(card, start);
  return (
    <div
      className={`inv-layer inv-paper ${className}`}
      style={{ "--wash-art": `url(${watercolour.src})` } as CSSProperties}
    >
      {drawing}
      {!still && (
        <>
          <p className="inv-say inv-fade" style={vars({ "--d": done })}>
            {invite(card)}
          </p>
          <Answer card={card} start={done + 0.25} onAnswer={onAnswer} />
        </>
      )}
    </div>
  );
}
