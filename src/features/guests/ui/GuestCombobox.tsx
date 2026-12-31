"use client";

import { useId } from "react";

import type { Guest } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import { useGuestCombobox } from "../hooks/useGuestCombobox";
import { GuestOptions, NobodyFree } from "./GuestOptions";

interface GuestComboboxProps {
  label: string;
  /** The guests that can be picked. */
  guests: Guest[];
  /** Everyone whose name fits what is typed but who can't be picked, each with the reason. */
  takenFor?: (query: string) => string[];
  /** The picked guest's id, or "" for none. */
  value: string;
  onChange: (id: string) => void;
  /** Adds the name that is typed as somebody new, where that can be done. */
  onAddNew?: (name: string) => void;
  hint?: string;
}

/** That a name is typed but nobody is picked, or else what the field is about. */
function PickerHint({ needsPick, hint }: { needsPick: boolean; hint: string | undefined }) {
  if (needsPick) return <small className="field-hint combobox-warning">{t("Pick a guest from the list.")}</small>;
  return hint ? <small className="field-hint">{hint}</small> : null;
}

/** One field to type a name and pick the guest from the matches below it. */
export function GuestCombobox({ label, guests, takenFor, value, onChange, onAddNew, hint }: GuestComboboxProps) {
  const id = useId();
  const listId = `${id}-list`;
  const optionId = (guest: Guest) => `${id}-option-${guest.id}`;
  const { inputRef, ...box } = useGuestCombobox({ guests, value, onChange, onAddNew }, optionId);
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
          aria-activedescendant={box.open && box.isNew ? `${id}-new` : box.activeId}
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
          >
            <NobodyFree
              id={`${id}-new`}
              reasons={takenFor?.(box.query) ?? []}
              newName={box.isNew ? box.query.trim() : ""}
              onAddNew={box.addNew}
            />
          </GuestOptions>
        )}
      </div>
      <PickerHint needsPick={needsPick} hint={hint} />
    </div>
  );
}
