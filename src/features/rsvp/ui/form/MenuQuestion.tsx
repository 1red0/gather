import { t } from "@/shared/i18n";
import { MenuChoice } from "@/shared/ui/MenuIcon";

import type { QuestionProps } from "./question";
import { guestMenus } from "./words";

/** The menu at the party of each of those who come. */
export function MenuQuestion({ link, answers: { menus }, change, who }: QuestionProps & { who: number[] }) {
  return (
    <fieldset className="rsvp-menus">
      <legend>{t("Menu")}</legend>
      {link.guests
        .filter((guest) => who.includes(guest.id))
        .map((guest) => (
          <div key={guest.id} className="form-field">
            <span>{guest.name}</span>
            <MenuChoice
              name={`menu_${guest.id}`}
              label={guest.name}
              value={menus[guest.id] ?? ""}
              options={guestMenus()}
              onChange={(menu) => change({ menus: { ...menus, [guest.id]: menu } })}
            />
          </div>
        ))}
    </fieldset>
  );
}
