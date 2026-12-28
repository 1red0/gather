"use client";

import { useSyncExternalStore } from "react";

import { LETTERING_NAMES } from "@/lib/client/look-names";
import { onThemeChoice, shownLettering } from "@/lib/client/theme";
import { LETTERINGS, type Lettering } from "@/lib/domain/enums";
import { t } from "@/lib/i18n";

/** The same words in each lettering, whatever the page shows now. */
export function LetteringPicker({ labelledBy, onPick }: { labelledBy: string; onPick: (lettering: Lettering) => void }) {
  const chosen = useSyncExternalStore(onThemeChoice, shownLettering, () => null);
  return (
    <div className="look-picker lettering-picker" role="radiogroup" aria-labelledby={labelledBy}>
      {LETTERINGS.map((lettering) => (
        <button key={lettering} type="button" role="radio" aria-checked={chosen === lettering} onClick={() => onPick(lettering)}>
          <span className={`look-preview lettering-${lettering}`} aria-hidden="true">{t("Our wedding")}</span>
          {t(LETTERING_NAMES[lettering])}
        </button>
      ))}
    </div>
  );
}
