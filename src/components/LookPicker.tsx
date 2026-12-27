"use client";

import { useSyncExternalStore, type ReactNode } from "react";

import { LOOK_NAMES } from "@/lib/client/look-names";
import { onThemeChoice, shownLook } from "@/lib/client/theme";
import { LOOKS, type Look } from "@/lib/domain/enums";
import { t } from "@/lib/i18n";

import { EmptyLeaves } from "./HeartLeaves";
import { AnswerWreath, EmptyFlowers, EmptySprig, SeatStem } from "./Plants";

/** A small piece of each look, drawn with its own parts. */
const PREVIEWS: Record<Look, ReactNode> = {
  "vine-numbers": <><EmptySprig /><SeatStem capacity={8} taken={6} /></>,
  vine: <EmptySprig />,
  leaves: <EmptyLeaves />,
  numbers: <AnswerWreath percent={70} />,
  "save-the-date": <><EmptyFlowers /><span className="look-script">Save the Date</span></>,
  plain: <span className="look-bar"><span /></span>,
};

/** One picture per look, whatever the page shows now. */
export function LookPicker({ labelledBy, onPick }: { labelledBy: string; onPick: (look: Look) => void }) {
  const chosen = useSyncExternalStore(onThemeChoice, shownLook, () => null);
  return (
    <div className="look-picker" role="radiogroup" aria-labelledby={labelledBy}>
      {LOOKS.map((look) => (
        <button key={look} type="button" role="radio" aria-checked={chosen === look} onClick={() => onPick(look)}>
          <span className={`look-preview is-${look}`} aria-hidden="true">{PREVIEWS[look]}</span>
          {t(LOOK_NAMES[look])}
        </button>
      ))}
    </div>
  );
}
