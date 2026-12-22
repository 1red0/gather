"use client";

import { LanguageSwitch } from "./Language";
import { ThemeIconSwitch } from "./ThemeSwitch";

/** Light or dark, and the language: in the menu, on the sign-in page and on RSVP links. */
export function QuickSwitches({ className }: { className: string }) {
  return (
    <div className={`quick-switches ${className}`}>
      <ThemeIconSwitch />
      <LanguageSwitch />
    </div>
  );
}
