"use client";

import { useId } from "react";

import type { Guest } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import { useGuestCombobox } from "../hooks/useGuestCombobox";
import { GuestOptions } from "./GuestOptions";

interface GuestComboboxProps {
  label: string;
  /** The guests that can be picked. */
  guests: Guest[];
  /** The picked guest's id, or "" for none. */
  value: string;
  onChange: (id: string) => void;
  hint?: string;
}

/** One field to type a name and pick the guest from the matches below it. */
export function GuestCombobox({ label, guests, value, onChange, hint }: GuestComboboxProps) {
  const id = useId();
  const listId = `${id}-list`;
  const optionId = (guest: Guest) => `${id}-option-${guest.id}`;
  const { inputRef, ...box } = useGuestCombobox({ guests, value, onChange }, optionId);
  const needsPick = box.unpicked && !box.open;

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
          aria-expanded={box.open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={box.activeId}
          aria-invalid={needsPick ? true : undefined}
          value={box.query}
          onChange={(event) => box.type(event.target.value)}
          onFocus={box.show}
          onClick={box.show}
          onBlur={box.leave}
          onKeyDown={box.onKeyDown}
        />
        {box.query && (
          <button
            type="button"
            className="combobox-clear"
            aria-label={t("Clear")}
            title={t("Clear")}
            // Keep focus in the field.
            onMouseDown={(event) => event.preventDefault()}
            onClick={box.clear}
          >
            ×
          </button>
        )}
        {box.open && (
          <GuestOptions
            id={listId}
            label={label}
            guests={box.matches}
            optionId={optionId}
            picked={value}
            activeIndex={box.activeIndex}
            onHover={box.setActive}
            onPick={box.pick}
          />
        )}
      </div>
      {needsPick ? (
        <small className="field-hint combobox-warning">{t("Pick a guest from the list to link them.")}</small>
      ) : (
        hint && <small className="field-hint">{hint}</small>
      )}
    </div>
  );
}
