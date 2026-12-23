"use client";

import type { ReactNode } from "react";

import { LanguageSwitch } from "./Language";
import { ThemeIconSwitch } from "./ThemeSwitch";

/**
 * Light or dark, and the language: in the menu, on the sign-in page and on RSVP
 * links. The menu adds the currency as a child; the other two show no amounts.
 */
export function QuickSwitches({ className, children }: { className: string; children?: ReactNode }) {
  return (
    <div className={`quick-switches ${className}`}>
      <ThemeIconSwitch />
      <LanguageSwitch />
      {children}
    </div>
  );
}
