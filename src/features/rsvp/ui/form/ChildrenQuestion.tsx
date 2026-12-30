import { ChildrenPicker } from "@/features/guests/ui/ChildrenPicker";
import { t } from "@/shared/i18n";

import type { Answer } from "../../model/rsvp-link";
import { Asked } from "./Asked";
import type { QuestionProps } from "./question";
import { YesNo } from "./YesNo";

/** Whether children come along, how many and, at the party, what each eats. */
export function ChildrenQuestion({
  answers: { bringsChildren, childMenus },
  change,
  missing,
  withMenus,
}: QuestionProps & { withMenus: boolean }) {
  /** "Yes" starts at one child (or what was there). */
  const pick = (answer: Answer) =>
    change({
      bringsChildren: answer,
      childMenus: answer === "yes" && childMenus.length === 0 ? ["child"] : childMenus,
    });
  return (
    <Asked question="children" missing={missing} className="rsvp-children" legend={t("Are you bringing children?")}>
      <div className="rsvp-choice is-compact">
        <YesNo name="children" value={bringsChildren} label={(yes) => (yes ? t("Yes") : t("No"))} onPick={pick} />
      </div>
      {bringsChildren === "yes" && (
        <ChildrenPicker
          menus={childMenus}
          onChange={(menus) => change({ childMenus: menus })}
          min={1}
          label={t("How many children?")}
          idPrefix="rsvp-children"
          withMenus={withMenus}
        />
      )}
    </Asked>
  );
}
