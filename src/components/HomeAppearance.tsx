"use client";

import { useSyncExternalStore } from "react";

import { onThemeChoice, showPalette, shownPalette } from "@/lib/client/theme";
import { translator, type Lang } from "@/lib/i18n";

import { PalettePicker } from "./PalettePicker";
import { ThemeSwitch } from "./ThemeSwitch";

/** The demo's pages with a picture here: public/home/<page>-<language>-<palette>-<theme>-<wide|phone>.webp, made by scripts/home-pictures.ts. */
export type Shown = "guests" | "seating" | "expenses" | "dashboard";
const WIDE = { width: 1280, height: 860 };
const PHONE = { width: 780, height: 1040 };

/** A screen of the app in the page's colours. The stylesheet shows the one in the visitor's theme, and the browser loads only that. */
export function Screen({ page, lang, alt }: { page: Shown; lang: Lang; alt: string }) {
  const palette = useSyncExternalStore(onThemeChoice, shownPalette, () => "green" as const);
  return (["light", "dark"] as const).map((theme) => {
    const file = (size: string) => `/home/${page}-${lang}-${palette}-${theme}-${size}.webp`;
    return (
      <picture key={theme} className={`home-screen is-${theme}`}>
        <source media="(max-width: 640px)" srcSet={file("phone")} {...PHONE} />
        {/* The files are made in the two sizes they are shown in. */}
        <img src={file("wide")} alt={alt} loading="lazy" decoding="async" {...WIDE} />
      </picture>
    );
  });
}

/** The app's own pickers. What is picked changes this page and its pictures at once, and the demo opens in it. */
export function HomeAppearance({ lang }: { lang: Lang }) {
  const t = translator(lang);
  return (
    <div className="home-box home-appearance">
      <div>
        <h3 id="home-theme">{t("Light or dark")}</h3>
        <ThemeSwitch labelledBy="home-theme" />
      </div>
      <div>
        <h3 id="home-colours">{t("Wedding colours")}</h3>
        <PalettePicker labelledBy="home-colours" onPick={showPalette} />
      </div>
      <p>{t("Pick what you like: this page changes at once, and the demo opens the same way.")}</p>
    </div>
  );
}
