import { PLACE_NAME } from "@/shared/client/event-details";
import { t } from "@/shared/i18n";

import { ceremoniesOf, isForSeveral } from "../../model/rsvp-link";
import { Asked } from "./Asked";
import type { QuestionProps } from "./question";
import { onlyAnswer, placeAnswer } from "./words";
import { YesNo } from "./YesNo";

/** Whether they come at all: one tap is enough to decline, however many places there are. */
export const ComesQuestion = ({ link, answers, change, missing }: QuestionProps) => (
  <Asked question="comes" missing={missing} className="rsvp-choice" legend={t("Your answer")} legendHidden>
    <YesNo
      name="comes"
      value={answers.comes}
      label={(yes) => onlyAnswer(yes, isForSeveral(link))}
      onPick={(comes) => change({ comes })}
    />
  </Asked>
);

/** To which of the ceremonies and the party they come. */
export function WhereQuestion({ link, answers, change, missing }: QuestionProps) {
  return (
    <div className="rsvp-places-choice">
      {[...ceremoniesOf(link), "restaurant" as const].map((kind) => (
        <Asked
          key={kind}
          question={`answer-${kind}`}
          missing={missing}
          className="rsvp-choice is-compact"
          legend={t(PLACE_NAME[kind])}
        >
          <YesNo
            name={`answer-${kind}`}
            value={kind === "restaurant" ? answers.party : answers.ceremonies[kind]}
            label={(yes) => placeAnswer(yes, isForSeveral(link))}
            onPick={(answer) =>
              change(
                kind === "restaurant" ? { party: answer } : { ceremonies: { ...answers.ceremonies, [kind]: answer } },
              )
            }
          />
        </Asked>
      ))}
    </div>
  );
}
