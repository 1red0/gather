"use client";

import { useEffect, useState } from "react";

import { hasCats } from "@/shared/appearance/vine-lines";
import { t } from "@/shared/i18n";

import type { GuestCard } from "../../model/invitation-card";
import { HeartDrawing } from "../art/heart";
import { Wreath } from "../art/wreath";
import { calm } from "./motion";
import { Answer } from "./Opened";
import { noteOf, PostcardBack } from "./PostcardBack";
import { Names, StackedNames, WeddingDate } from "./words";

/** The drawing, with everything already in place. */
const Front = ({ card }: { card: GuestCard }) => (
  <span className="inv-side inv-front inv-still">
    {hasCats(card.design) ? (
      <>
        <HeartDrawing start={0} cats />
        <Names names={card.names} date={card.date} start={0} size={0.1} width={0.74} />
      </>
    ) : (
      <>
        <Wreath start={0}>
          <div className="inv-in-wreath">
            <StackedNames names={card.names} start={0} size={0.115} width={0.44} />
          </div>
        </Wreath>
        <WeddingDate date={card.date} start={0} size={0.08} />
      </>
    )}
  </span>
);

/** A postcard thrown on the table: the drawing on the front, a few handwritten words on the back. */
export function Postcard({
  card,
  still,
  onAnswer,
}: {
  card: GuestCard;
  still?: boolean | undefined;
  onAnswer?: (() => void) | undefined;
}) {
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    if (still || flipped) return;
    const timer = setTimeout(() => setFlipped(true), calm() ? 0 : 3100);
    return () => clearTimeout(timer);
  }, [still, flipped]);

  if (still)
    return (
      <div className="inv-layer inv-desk">
        <span className="inv-postcard">
          <span className="inv-turn">
            <Front card={card} />
          </span>
        </span>
      </div>
    );

  const note = noteOf(card);
  return (
    <div className="inv-layer inv-desk">
      <button
        type="button"
        className={`inv-postcard${flipped ? " is-flipped" : ""}`}
        aria-label={flipped ? undefined : t("Turn the postcard over")}
        // Turned over there is nothing left to press; a tap only finishes the writing.
        tabIndex={flipped ? -1 : undefined}
        onClick={(event) => {
          if (flipped) return;
          event.stopPropagation();
          setFlipped(true);
        }}
      >
        <span className="inv-turn">
          <Front card={card} />
          <PostcardBack card={card} note={note} />
        </span>
      </button>
      {flipped ? (
        <Answer card={card} start={note.written + 0.9} onAnswer={onAnswer} />
      ) : (
        <span className="inv-answer-space" />
      )}
    </div>
  );
}
