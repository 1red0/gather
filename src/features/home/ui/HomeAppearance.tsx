"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import {
  onThemeChoice,
  showLettering,
  showLook,
  showMaterial,
  showPalette,
  shownLettering,
  shownLook,
  shownMaterial,
  shownPalette,
  tellFrame,
} from "@/shared/appearance/theme";
import { DEFAULT_LOOK } from "@/shared/domain/enums";
import { translator, type Lang } from "@/shared/i18n";

import { LookPicker } from "@/shared/appearance/LookPicker";
import { PalettePicker } from "@/shared/appearance/PalettePicker";
import { LetteringPicker, MaterialPicker } from "@/shared/appearance/StylePickers";
import { ThemeSwitch } from "@/shared/appearance/ThemeSwitch";

/** The demo's pages with a picture here: public/home/<page>-<language>-<palette>-<theme>-<wide|phone>.webp, made by scripts/home-pictures.ts. */
export type Shown = "guests" | "seating" | "expenses" | "dashboard";
const WIDE = { width: 1280, height: 860 };
const PHONE = { width: 780, height: 1040 };

/** Whether the pictures, taken with the usual look, letters and material, show what is picked. */
const picturesShowIt = () =>
  shownLook() === DEFAULT_LOOK && shownLettering() === "simple" && shownMaterial() === "smooth";

/**
 * The demo's own screen in place of its picture, shrunk to the same size, so that it can show
 * every choice. The browser loads it when it comes near, and it shows once it is ready.
 */
function LiveScreen({ page, lang }: { page: Shown; lang: Lang }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const element = frame.current;
    const place = element?.parentElement;
    if (!element || !place) return;
    const fit = () => element.style.setProperty("--fit", String(place.clientWidth / element.offsetWidth));
    const resized = new ResizeObserver(fit);
    resized.observe(place);
    // The frame's own width changes too, between the phone's screen and the wide one.
    resized.observe(element);
    const quiet = onThemeChoice(() => tellFrame(element));
    return () => {
      resized.disconnect();
      quiet();
    };
  }, []);
  // Only looked at: the link around the picture is what opens the demo.
  return (
    <iframe
      ref={frame}
      className="home-live"
      src={`/demo/${page}`}
      lang={lang}
      title="Gather"
      loading="lazy"
      tabIndex={-1}
      aria-hidden="true"
      inert
    />
  );
}

/** A screen of the app as the visitor has set it: its picture, and the real screen over it once they pick what no picture has. */
export function Screen({ page, lang, alt }: { page: Shown; lang: Lang; alt: string }) {
  const pictured = useSyncExternalStore(onThemeChoice, picturesShowIt, () => true);
  // Once loaded it stays: it follows every later choice at once.
  const [live, setLive] = useState(false);
  if (!pictured && !live) setLive(true);
  return (
    <>
      <a href={`/demo/${page}`} tabIndex={-1} aria-hidden="true">
        <Picture page={page} lang={lang} alt={alt} />
      </a>
      {live && <LiveScreen page={page} lang={lang} />}
    </>
  );
}

/** A screen of the app in the page's colours. The stylesheet shows the one in the visitor's theme, and the browser loads only that. */
function Picture({ page, lang, alt }: { page: Shown; lang: Lang; alt: string }) {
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
      <div>
        <h3 id="home-look">{t("The app's look")}</h3>
        <LookPicker labelledBy="home-look" onPick={showLook} />
      </div>
      <div>
        <h3 id="home-lettering">{t("The app's lettering")}</h3>
        <LetteringPicker labelledBy="home-lettering" onPick={showLettering} />
      </div>
      <div>
        <h3 id="home-material">{t("The app's material")}</h3>
        <MaterialPicker labelledBy="home-material" onPick={showMaterial} />
      </div>
      <p>
        {t("Pick what you like: this page and the pictures below change at once, and the demo opens the same way.")}
      </p>
    </div>
  );
}
