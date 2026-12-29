import { choiceLabel } from "@/features/records/model/choices";
import type { Guest } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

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
}) {
  return (
    <div className="combobox-list" id={id} role="listbox" aria-label={label}>
      {guests.length === 0 && (
        <div className="combobox-empty" role="presentation">
          {t("No matching guest")}
        </div>
      )}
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
