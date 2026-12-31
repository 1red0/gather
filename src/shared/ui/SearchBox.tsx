"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";

import { hasDialog, isTyping } from "@/shared/client/keyboard";
import { t } from "@/shared/i18n";

/**
 * The search field of a list: a × to clear it, Escape clears it too, and on
 * a computer "/" jumps to it from anywhere on the page.
 */
export function SearchBox({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  // On a slow phone one can type before the page is ready: that is searched too, not wiped.
  const keepTyped = useEffectEvent(() => {
    const typed = inputRef.current?.value ?? "";
    if (typed !== value) onChange(typed);
  });
  useLayoutEffect(() => keepTyped(), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
      // Not while a dialog is open over the list.
      if (hasDialog()) return;
      event.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className={`search-box${value ? " has-value" : ""}`}>
      <span className="search-icon" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        aria-label={label}
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value) {
            event.preventDefault();
            onChange("");
          }
        }}
      />
      {value ? (
        <button
          className="search-clear"
          type="button"
          aria-label={t("Clear search")}
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
        >
          ×
        </button>
      ) : (
        <kbd className="search-shortcut" aria-hidden="true" title={t("Press / to search")}>
          /
        </kbd>
      )}
    </div>
  );
}
