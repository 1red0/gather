"use client";

import { useSyncExternalStore, type ReactNode } from "react";

import { LOOK_NAMES } from "./look-names";
import { onThemeChoice, shownLook } from "./theme";
import { LOOKS, type Look } from "@/shared/domain/enums";
import { translator } from "@/shared/i18n";

import { EmptyLeaves } from "./HeartLeaves";
import { useLanguage } from "./Language";
import { AnswerWreath } from "./AnswerWreath";
import { EmptyFlowers } from "./LaidFlowers";
import { EmptySprig } from "./PageVines";
import { SeatStem } from "./GrowingNumbers";
import { RadioGroup } from "@/shared/ui/RadioGroup";

/** A small piece of each look, drawn with its own parts. */
const PREVIEWS: Record<Look, ReactNode> = {
  "vine-numbers": (
    <>
      <EmptySprig />
      <SeatStem capacity={8} taken={6} />
    </>
  ),
  vine: <EmptySprig />,
  leaves: <EmptyLeaves />,
  numbers: <AnswerWreath percent={70} />,
  "save-the-date": <EmptyFlowers />,
  plain: (
    <span className="look-bar">
      <span />
    </span>
  ),
};

/** One picture per look, whatever the page shows now. */
export function LookPicker({ labelledBy, onPick }: { labelledBy: string; onPick: (look: Look) => void }) {
  const t = translator(useLanguage().lang);
  const chosen = useSyncExternalStore(onThemeChoice, shownLook, () => null);
  return (
    <RadioGroup
      className="look-picker"
      aria-labelledby={labelledBy}
      chosen={chosen}
      onPick={onPick}
      options={LOOKS.map((look) => ({
        value: look,
        content: (
          <>
            <span className={`look-preview is-${look}`} aria-hidden="true">
              {PREVIEWS[look]}
            </span>
            {t(LOOK_NAMES[look])}
          </>
        ),
      }))}
    />
  );
}
