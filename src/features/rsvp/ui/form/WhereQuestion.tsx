import { PLACE_NAME } from "@/shared/client/event-details";
import { t } from "@/shared/i18n";

import { type Ceremony, ceremoniesOf, isForSeveral } from "../../model/rsvp-link";
import type { QuestionProps } from "./question";
import { onlyAnswer, placeAnswer } from "./words";
import { YesNo } from "./YesNo";

/** Whether they come: once, or for each ceremony and the party. */
export function WhereQuestion({ link, answers, change }: QuestionProps) {
  const several = isForSeveral(link);
  const toParty = { value: answers.party, onPick: (party: "yes" | "no") => change({ party }) };
  if (ceremoniesOf(link).length === 0)
    return (
      <fieldset className="rsvp-choice">
        <legend className="visually-hidden">{t("Your answer")}</legend>
        <YesNo name="status" label={(yes) => onlyAnswer(yes, several)} {...toParty} />
      </fieldset>
    );
  const pickAt = (kind: Ceremony) => ({
    value: answers.ceremonies[kind],
    onPick: (answer: "yes" | "no") => change({ ceremonies: { ...answers.ceremonies, [kind]: answer } }),
  });
  return (
    <div className="rsvp-places-choice">
      {(link.places ?? []).map(({ kind }) => (
        <fieldset key={kind} className="rsvp-choice is-compact">
          <legend>{t(PLACE_NAME[kind])}</legend>
          <YesNo
            name={`answer-${kind}`}
            label={(yes) => placeAnswer(yes, several)}
            {...(kind === "restaurant" ? toParty : pickAt(kind))}
          />
        </fieldset>
      ))}
    </div>
  );
}
