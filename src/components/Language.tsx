"use client";

import { createContext, Fragment, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { DEFAULT_LANG, isLang, LANG_COOKIE, LANGS, setCurrentLang, t, type Lang } from "@/lib/i18n";

const LanguageContext = createContext<{ lang: Lang; setLang: (lang: Lang) => void } | null>(null);

function readCookie(): Lang {
  const match = document.cookie.match(new RegExp(`(?:^|; )${LANG_COOKIE.replace(".", "\\.")}=([^;]*)`));
  const value = match ? decodeURIComponent(match[1]) : null;
  return isLang(value) ? value : DEFAULT_LANG;
}

/**
 * Holds the interface language. The page first renders in the default
 * language (as the server does), then switches to the saved one. Changing
 * the language re-mounts the page so every text is rendered again.
 */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(DEFAULT_LANG);
  setCurrentLang(lang);

  useEffect(() => {
    const saved = readCookie();
    // The saved choice is only known in the browser, after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved !== DEFAULT_LANG) setLangState(saved);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    setLangState(next);
  }, []);

  return (
    <LanguageContext.Provider value={{ lang, setLang }}>
      <Fragment key={lang}>{children}</Fragment>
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
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const { lang, setLang } = useLanguage();
  return (
    <div className={`lang-switch ${className}`} role="group" aria-label={t("Language")}>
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
