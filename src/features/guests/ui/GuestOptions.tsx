import type { ReactNode } from "react";

import { choiceLabel } from "@/features/records/model/choices";
import type { Guest } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

/** Nobody to pick for what is typed: why not, and the name as somebody new. */
export function NobodyFree({
  id,
  reasons,
  newName,
  onAddNew,
}: {
  id: string;
  reasons: string[];
  /** The name that can be added; "" when nothing is typed. */
  newName: string;
  onAddNew: () => void;
}) {
  return (
    <>
      {(reasons.length > 0 ? reasons : [t("No matching guest")]).map((reason) => (
        <div key={reason} className="combobox-empty" role="presentation">
          {reason}
        </div>
      ))}
      {newName && (
        <button
          id={id}
          type="button"
          role="option"
          tabIndex={-1}
          aria-selected={false}
          className="is-active"
          onMouseDown={(event) => event.preventDefault()}
          onClick={onAddNew}
        >
          <span className="combobox-name">{t('Add "{name}" as a new guest', { name: newName })}</span>
        </button>
      )}
    </>
  );
}

/** The guests to pick from, under the field they are typed in; that field keeps the focus and the keys. */
export function GuestOptions({
  id,
  label,
  guests,
  optionId,
  picked,
  activeIndex,
  onHover,
  onPick,
  children,
}: {
  id: string;
  label: string;
  guests: Guest[];
  optionId: (guest: Guest) => string;
  /** The picked guest's id, or "" for none. */
  picked: string;
  activeIndex: number;
  onHover: (index: number) => void;
  onPick: (guest: Guest) => void;
  /** What stands there when nobody matches. */
  children: ReactNode;
}) {
  return (
    <div className="combobox-list" id={id} role="listbox" aria-label={label}>
      {guests.length === 0 && children}
      {guests.map((guest, index) => (
        <button
          key={guest.id}
          id={optionId(guest)}
          type="button"
          role="option"
          tabIndex={-1}
          aria-selected={String(guest.id) === picked}
          className={index === activeIndex ? "is-active" : undefined}
          onMouseDown={(event) => event.preventDefault()}
          onMouseMove={() => index !== activeIndex && onHover(index)}
          onClick={() => onPick(guest)}
        >
          <span className="combobox-name">{guest.name}</span>
          {guest.guest_side !== "none" && (
            <span className="combobox-meta">{choiceLabel("guest_side", guest.guest_side)}</span>
          )}
        </button>
      ))}
    </div>
  );
}
