"use client";

import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";

import { previewFrame } from "@/shared/client/preview";
import { currentLang, DEFAULT_LANG, isLang, LANGS, setCurrentLang, t, type Lang } from "@/shared/i18n";
import { LANG_COOKIE } from "@/shared/i18n/cookie";
import { guestLang } from "@/shared/i18n/guest-lang";
import { itemAt } from "@/shared/item-at";
import { doNothing } from "@/shared/nothing";

const LanguageContext = createContext<{ lang: Lang; setLang: (lang: Lang) => void } | null>(null);

/** Before anyone picks a language: Romanian, but a guest's page also goes by the link and by the phone. */
function firstLang(): Lang {
  const { pathname, search } = window.location;
  if (!pathname.startsWith("/rsvp/")) return DEFAULT_LANG;
  return guestLang({
    asked: new URLSearchParams(search).get("lang"),
    languages: navigator.languages,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
}

/** A page in the home page's frame is in that page's language, whatever this browser was set to. */
function savedLang(): Lang {
  const frame = previewFrame()?.getAttribute("lang");
  return isLang(frame) ? frame : (readCookie() ?? firstLang());
}

function readCookie(): Lang | null {
  const match = new RegExp(`(?:^|; )${LANG_COOKIE.replace(".", "\\.")}=([^;]*)`).exec(document.cookie);
  const value = match ? decodeURIComponent(itemAt(match, 1)) : null;
  return isLang(value) ? value : null;
}

const saveLang = (lang: Lang) => {
  document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
};

/**
 * Holds the interface language. The page first renders in the default
 * language (as the server does), then switches to the saved one. Changing
 * the language re-mounts the page so every text is rendered again.
 */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(DEFAULT_LANG);
  setCurrentLang(lang);

  useEffect(() => {
    const saved = savedLang();
    // The saved choice is only known in the browser, after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved !== DEFAULT_LANG) setLangState(saved);
  }, []);

  useEffect(() => {
    // Not `lang`: a <PageLanguage> inside has the last word.
    document.documentElement.lang = currentLang();
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    saveLang(next);
    setLangState(next);
  }, []);

  return (
    <LanguageContext.Provider value={{ lang, setLang }}>
      <Fragment key={lang}>{children}</Fragment>
    </LanguageContext.Provider>
  );
}

/**
 * A page whose address says its language ("/en"), whatever this browser was
 * set to. The server writes such a page through translator(): t() is Romanian
 * there, so nothing inside may use it before the browser has taken over. Links
 * out of the page load the next one whole (plain <a>) and take the language along.
 */
export function PageLanguage({ lang, children }: { lang: Lang; children: ReactNode }) {
  if (typeof window !== "undefined") setCurrentLang(lang);

  useEffect(() => {
    // The page may wake up after the provider around it has set this.
    document.documentElement.lang = lang;
  }, [lang]);

  function keepLanguage(event: MouseEvent) {
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="/"]');
    if (!link) return;
    const next = isLang(link.hreflang) ? link.hreflang : lang;
    if (next !== (readCookie() ?? DEFAULT_LANG)) saveLang(next);
  }

  return (
    <LanguageContext.Provider value={{ lang, setLang: doNothing }}>
      <div lang={lang} onClickCapture={keepLanguage}>
        {children}
      </div>
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used inside <LanguageProvider>");
  return context;
}

const NAMES: Record<Lang, string> = { ro: "Română", en: "English" };

/** RO / EN toggle. */
export function LanguageSwitch() {
  const { lang, setLang } = useLanguage();
  return (
    <div className="lang-switch" role="group" aria-label={t("Language")}>
      {LANGS.map((option) => (
        <button
          key={option}
          type="button"
          lang={option}
          title={NAMES[option]}
          aria-pressed={lang === option}
          className={lang === option ? "is-active" : undefined}
          onClick={() => setLang(option)}
        >
          {option.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
