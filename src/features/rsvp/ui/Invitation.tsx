"use client";

import { type MouseEvent, useEffect, useRef, useState } from "react";

import { opensOnTap } from "@/shared/appearance/vine-lines";

import type { GuestCard } from "../model/invitation-card";
import { Closed } from "./invitation/Closed";
import { Opened } from "./invitation/Opened";
import { Postcard } from "./invitation/Postcard";
import { pen, script } from "./invitation/fonts";
import { loadArt } from "./invitation/load-art";
import { settle } from "./invitation/motion";
import { InPage } from "./invitation/words";

interface Drawing {
  card: GuestCard;
  still?: boolean | undefined;
  onAnswer?: (() => void) | undefined;
}

/** The drawing of the design it has. */
function Drawn(drawing: Drawing) {
  const { design } = drawing.card;
  if (opensOnTap(design)) return <Closed {...drawing} />;
  if (design.endsWith("postcard")) return <Postcard {...drawing} />;
  return <Opened {...drawing} start={0.3} />;
}

/**
 * The invitation a guest's link opens with. It plays once; a tap shows it
 * finished. `still` draws only how it looks, for the picker's small pictures.
 * Without `onAnswer` (a preview) its button does nothing. To play it again,
 * give it a new `key`. `inPage` is for a page with a title of its own.
 */
export function Invitation({
  card,
  still,
  inPage = still,
  onAnswer,
}: {
  card: GuestCard;
  still?: boolean;
  inPage?: boolean;
  onAnswer?: () => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(!!still);

  useEffect(() => {
    let gone = false;
    if (!still) void loadArt().then(() => !gone && setReady(true));
    return () => {
      gone = true;
    };
  }, [still]);

  function finish(event: MouseEvent) {
    if (still || (event.target as Element).closest(".inv-answer")) return;
    if (stage.current) settle(stage.current);
  }

  return (
    // Only a shortcut for impatient taps: with a keyboard the button is there to press from the start.
    <div
      ref={stage}
      role="presentation"
      className={`inv-stage ${script.variable} ${pen.variable}${still ? " inv-still" : ""}`}
      data-design={card.design}
      onClick={finish}
    >
      <InPage value={!!inPage}>{ready && <Drawn card={card} still={still} onAnswer={onAnswer} />}</InPage>
    </div>
  );
}
