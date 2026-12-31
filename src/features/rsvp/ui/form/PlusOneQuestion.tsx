import { t } from "@/shared/i18n";
import { MenuChoice } from "@/shared/ui/MenuIcon";

import { isForSeveral } from "../../model/rsvp-link";
import { Asked } from "./Asked";
import { DietField } from "./DietField";
import type { QuestionProps } from "./question";
import { guestMenus } from "./words";
import { YesNo } from "./YesNo";

const bringing = (yes: boolean) => (yes ? t("Yes, I'm bringing someone") : t("No, I'm coming alone"));
/** One of the two invited comes without the other. */
const bringingSomeoneElse = (yes: boolean) => (yes ? t("Yes, with someone else") : t("No, without a plus-one"));

/** Whether `guestId`, who comes alone, brings somebody, who that is and, at the party, what they eat. */
export function PlusOneQuestion({
  link,
  answers: { bringsPlusOne, plusOneName, plusOneMenu, plusOneDiet },
  change,
  missing,
  guestId,
  withMenu,
}: QuestionProps & { guestId: number | undefined; withMenu: boolean }) {
  const alone = isForSeveral(link) ? link.guests.find((guest) => guest.id === guestId) : undefined;
  const unnamed = missing === "plus_one_name";
  return (
    <Asked
      question="plus_one"
      missing={missing}
      className="rsvp-plus-one"
      legend={alone ? t("Is {name} bringing someone else?", { name: alone.name }) : t("Are you bringing a plus-one?")}
    >
      <div className="rsvp-choice is-compact">
        <YesNo
          name="plus_one"
          value={bringsPlusOne}
          label={alone ? bringingSomeoneElse : bringing}
          onPick={(answer) => change({ bringsPlusOne: answer })}
        />
      </div>
      {bringsPlusOne === "yes" && (
        <label className={`form-field${unnamed ? " is-invalid" : ""}`} data-question="plus_one_name">
          <span>{t("Their name")}</span>
          <input
            type="text"
            name="plus_one_name"
            autoComplete="off"
            maxLength={120}
            required
            aria-invalid={unnamed || undefined}
            value={plusOneName}
            onChange={(event) => change({ plusOneName: event.target.value })}
          />
          {unnamed && <small className="field-problem">{t("Write their name; the first name is enough.")}</small>}
        </label>
      )}
      {bringsPlusOne === "yes" && withMenu && (
        <>
          <div className="form-field">
            <span>{t("Their menu")}</span>
            <MenuChoice
              name="plus_one_menu"
              label={t("Their menu")}
              value={plusOneMenu}
              options={guestMenus()}
              onChange={(menu) => change({ plusOneMenu: menu })}
            />
          </div>
          <DietField
            name="plus_one_diet"
            about={plusOneName}
            value={plusOneDiet}
            onChange={(diet) => change({ plusOneDiet: diet })}
          />
        </>
      )}
    </Asked>
  );
}
