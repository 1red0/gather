"use client";

import { useEffect, useState } from "react";

import { t } from "@/shared/i18n";

import type { GuestCard } from "../../model/invitation-card";
import { Opened } from "./Opened";
import { Envelope, PawDoors } from "./covers";
import { calm, settle } from "./motion";

/** An invitation closed until it is tapped. */
export function Closed({
  card,
  still,
  onAnswer,
}: {
  card: GuestCard;
  still?: boolean | undefined;
  onAnswer?: (() => void) | undefined;
}) {
  const [state, setState] = useState<"closed" | "opening" | "open">("closed");
  const doors = card.design === "cats-paws";
  const cover = doors ? <PawDoors guests={card.guests} /> : <Envelope guests={card.guests} />;
  const opensIn = doors ? 2500 : 2100;
  const className = `inv-layer ${doors ? "inv-doors" : "inv-desk"}${state === "opening" ? " is-open" : ""}`;

  useEffect(() => {
    if (state !== "opening") return;
    const timer = setTimeout(() => setState("open"), calm() ? 0 : opensIn);
    return () => clearTimeout(timer);
  }, [state, opensIn]);

  if (still) return <div className={className}>{cover}</div>;
  return (
    <>
      {state !== "closed" && (
        // Behind the doors the drawing is already there; the letter comes out of the envelope first.
        <div className={doors ? "inv-inside" : "inv-inside is-letter"}>
          <Opened card={card} start={doors ? -1.2 : 1.6} onAnswer={onAnswer} />
        </div>
      )}
      {state !== "open" && (
        <button
          type="button"
          className={className}
          aria-label={t("Invitation for {names}. Tap to open it.", { names: card.guests.join(" & ") })}
          onClick={(event) => {
            event.stopPropagation();
            // Tapped while it still arrives: it must be in place, or opening it jumps to the end.
            settle(event.currentTarget);
            setState("opening");
          }}
        >
          {cover}
        </button>
      )}
    </>
  );
}
