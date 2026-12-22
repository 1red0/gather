"use client";

import { useSyncExternalStore } from "react";

import { onThemeChoice, saveThemeChoice, THEME_CHOICES, themeChoice, type ThemeChoice } from "@/lib/client/theme";
import { t } from "@/lib/i18n";

const NAMES: Record<ThemeChoice, string> = { system: "System", light: "Light", dark: "Dark" };

/** System / Light / Dark, applied at once and remembered in this browser. */
export function ThemeSwitch({ labelledBy }: { labelledBy: string }) {
  const chosen = useSyncExternalStore(onThemeChoice, () => themeChoice(document.cookie), () => null);
  return (
    <div className="segmented theme-switch" role="radiogroup" aria-labelledby={labelledBy}>
      {THEME_CHOICES.map((choice) => (
        <button key={choice} type="button" role="radio" aria-checked={chosen === choice} onClick={() => saveThemeChoice(choice)}>
          {t(NAMES[choice])}
        </button>
      ))}
    </div>
  );
}
