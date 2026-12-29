"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import type { ApiRecord } from "@/lib/client/api";
import { searchGuests } from "@/lib/client/guest-search";
import { choiceLabel } from "@/lib/client/resources";
import { t } from "@/lib/i18n";

interface GuestComboboxProps {
  label: string;
  /** The guests that can be picked. */
  guests: ApiRecord[];
  /** The picked guest's id, or "" for none. */
  value: string;
  onChange: (id: string) => void;
  hint?: string;
}

/** One field to type a name and pick the guest from the matches below it. */
export function GuestCombobox({ label, guests, value, onChange, hint }: GuestComboboxProps) {
  const id = useId();
  const listId = `${id}-list`;
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = guests.find((guest) => String(guest.id) === value);
  const [query, setQuery] = useState(selected ? String(selected.name) : "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  // While a guest is picked and the text still shows their name, list everyone.
  const showingSelection = selected !== undefined && query === String(selected.name);
  const matches = searchGuests(guests, showingSelection ? "" : query);
  const activeIndex = Math.min(active, matches.length - 1);
  const unpicked = !selected && query.trim() !== "";
  const activeId = open && matches[activeIndex] ? `${id}-option-${matches[activeIndex].id}` : undefined;

  // Keep the highlighted guest visible in a long list.
  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  function pick(guest: ApiRecord) {
    onChange(String(guest.id));
    setQuery(String(guest.name));
    setOpen(false);
  }

  function clear() {
    onChange("");
    setQuery("");
    setActive(0);
    setOpen(true);
    inputRef.current?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (!matches.length) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((activeIndex + step + matches.length) % matches.length);
    } else if (event.key === "Enter") {
      // Enter picks the highlighted guest instead of saving the form.
      if (open && matches[activeIndex]) {
        event.preventDefault();
        pick(matches[activeIndex]);
      }
    } else if (event.key === "Escape") {
      if (open) {
        // Close the list, not the dialog.
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
    } else if (event.key === "Home" || event.key === "End") {
      if (open && matches.length) {
        event.preventDefault();
        setActive(event.key === "Home" ? 0 : matches.length - 1);
      }
    }
  }

  return (
    <div className="form-field is-wide guest-combobox">
      <label htmlFor={`${id}-input`}>{label}</label>
      <div className="combobox-control">
        <input
          ref={inputRef}
          id={`${id}-input`}
          type="text"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          placeholder={t("Type a name…")}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          aria-invalid={unpicked && !open ? true : undefined}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            setOpen(true);
            if (value) onChange("");
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => {
            setOpen(false);
            // A name typed in full (one match left) counts as picked.
            if (!selected && query.trim()) {
              const found = searchGuests(guests, query);
              if (found.length === 1) pick(found[0]);
            }
          }}
          onKeyDown={handleKeyDown}
        />
        {query && (
          <button
            type="button"
            className="combobox-clear"
            aria-label={t("Clear")}
            title={t("Clear")}
            // Keep focus in the field.
            onMouseDown={(event) => event.preventDefault()}
            onClick={clear}
          >
            ×
          </button>
        )}
        {open && (
          <ul className="combobox-list" id={listId} role="listbox" aria-label={label}>
            {matches.length ? (
              matches.map((guest, index) => (
                <li
                  key={guest.id}
                  id={`${id}-option-${guest.id}`}
                  role="option"
                  aria-selected={String(guest.id) === value}
                  className={index === activeIndex ? "is-active" : undefined}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseMove={() => index !== activeIndex && setActive(index)}
                  onClick={() => pick(guest)}
                >
                  <span className="combobox-name">{String(guest.name)}</span>
                  {guest.guest_side && guest.guest_side !== "none" && (
                    <span className="combobox-meta">{choiceLabel("guest_side", guest.guest_side)}</span>
                  )}
                </li>
              ))
            ) : (
              <li className="combobox-empty" role="presentation">
                {t("No matching guest")}
              </li>
            )}
          </ul>
        )}
      </div>
      {unpicked && !open ? (
        <small className="field-hint combobox-warning">{t("Pick a guest from the list to link them.")}</small>
      ) : (
        hint && <small className="field-hint">{hint}</small>
      )}
    </div>
  );
}
