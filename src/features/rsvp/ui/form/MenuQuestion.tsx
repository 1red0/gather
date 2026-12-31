import { t } from "@/shared/i18n";
import { MenuChoice } from "@/shared/ui/MenuIcon";

import { DietField } from "./DietField";
import type { QuestionProps } from "./question";
import { guestMenus } from "./words";

/** The menu at the party of each of those who come. */
export function MenuQuestion({ link, answers: { menus, diets }, change, who }: QuestionProps & { who: number[] }) {
  return (
    <fieldset className="rsvp-menus">
      <legend>{t("Menu")}</legend>
      {link.guests
        .filter((guest) => who.includes(guest.id))
        .map((guest) => (
          <div key={guest.id} className="rsvp-food">
            <div className="form-field">
              <span>{guest.name}</span>
              <MenuChoice
                name={`menu_${guest.id}`}
                label={guest.name}
                value={menus[guest.id] ?? ""}
                options={guestMenus()}
                onChange={(menu) => change({ menus: { ...menus, [guest.id]: menu } })}
              />
            </div>
            <DietField
              name={`diet_${guest.id}`}
              about={guest.name}
              value={diets[guest.id] ?? ""}
              onChange={(diet) => change({ diets: { ...diets, [guest.id]: diet } })}
            />
          </div>
        ))}
      <small className="field-hint">
        {t(
          "The couple sees what you write about food and tells the restaurant. If a child can't eat something, add it to yours.",
        )}
      </small>
    </fieldset>
  );
}
