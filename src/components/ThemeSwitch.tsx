"use client";

import { useSyncExternalStore, type ReactNode } from "react";

import { onThemeChoice, saveThemeChoice, THEME_CHOICES, themeChoice, type ThemeChoice } from "@/lib/client/theme";
import { translator } from "@/lib/i18n";

import { useLanguage } from "./Language";

const NAMES: Record<ThemeChoice, string> = { system: "System", light: "Light", dark: "Dark" };

/** Drawn here, not in IconLibrary: the RSVP page doesn't load the planner's icons. */
const ICONS: Record<ThemeChoice, ReactNode> = {
  system: (
    <>
      <rect x="3.5" y="4.5" width="17" height="11.5" rx="1.5" />
      <path d="M12 16v4M8 20h8" />
    </>
  ),
  light: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
    </>
  ),
  dark: <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" />,
};

function useThemeChoice() {
  return useSyncExternalStore(
    onThemeChoice,
    () => themeChoice(document.cookie),
    () => null,
  );
}

/** In the language of the page around it: the home page is written on the server in both. */
const useT = () => translator(useLanguage().lang);

/** System / Light / Dark, applied at once and remembered in this browser. */
export function ThemeSwitch({ labelledBy }: { labelledBy: string }) {
  const t = useT();
  const chosen = useThemeChoice();
  return (
    <div className="segmented theme-switch" role="radiogroup" aria-labelledby={labelledBy}>
      {THEME_CHOICES.map((choice) => (
        <button
          key={choice}
          type="button"
          role="radio"
          aria-checked={chosen === choice}
          onClick={() => saveThemeChoice(choice)}
        >
          {t(NAMES[choice])}
        </button>
      ))}
    </div>
  );
}

/** The same choice as icons, a pill that sits beside the RO / EN switch. */
export function ThemeIconSwitch() {
  const t = useT();
  const chosen = useThemeChoice();
  return (
    <div className="lang-switch" role="radiogroup" aria-label={t("Appearance")}>
      {THEME_CHOICES.map((choice) => (
        <button
          key={choice}
          type="button"
          role="radio"
          aria-checked={chosen === choice}
          aria-label={t(NAMES[choice])}
          title={t(NAMES[choice])}
          className={chosen === choice ? "is-active" : undefined}
          onClick={() => saveThemeChoice(choice)}
        >
          <svg className="theme-icon" viewBox="0 0 24 24" aria-hidden="true">
            {ICONS[choice]}
          </svg>
        </button>
      ))}
    </div>
  );
}
