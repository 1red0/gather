import { PLACE_NAME } from "@/shared/client/event-details";
import { t } from "@/shared/i18n";

import { ceremoniesOf, isForSeveral } from "../../model/rsvp-link";
import type { QuestionProps } from "./question";
import { onlyAnswer, placeAnswer } from "./words";
import { YesNo } from "./YesNo";

/** Whether they come: once, or for each ceremony and the party. */
export function WhereQuestion({ link, answers, change }: QuestionProps) {
  const ceremonies = ceremoniesOf(link);
  const several = isForSeveral(link);
  const toParty = { value: answers.party, onPick: (party: "yes" | "no") => change({ party }) };
  if (ceremonies.length === 0)
    return (
      <fieldset className="rsvp-choice">
        <legend className="visually-hidden">{t("Your answer")}</legend>
        <YesNo name="status" label={(yes) => onlyAnswer(yes, several)} {...toParty} />
      </fieldset>
    );
  return (
    <div className="rsvp-places-choice">
      {ceremonies.map((kind) => (
        <fieldset key={kind} className="rsvp-choice is-compact">
          <legend>{t(PLACE_NAME[kind])}</legend>
          <YesNo
            name={`answer-${kind}`}
            value={answers.ceremonies[kind]}
            label={(yes) => placeAnswer(yes, several)}
            onPick={(answer) => change({ ceremonies: { ...answers.ceremonies, [kind]: answer } })}
          />
        </fieldset>
      ))}
      <fieldset className="rsvp-choice is-compact">
        <legend>{t(PLACE_NAME.restaurant)}</legend>
        <YesNo name="answer-restaurant" label={(yes) => placeAnswer(yes, several)} {...toParty} />
      </fieldset>
    </div>
  );
}
