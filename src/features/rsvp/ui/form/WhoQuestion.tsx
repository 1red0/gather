import { t } from "@/shared/i18n";

import { Asked } from "./Asked";
import type { QuestionProps } from "./question";

/** Two people on the invitation: which of them come. */
export function WhoQuestion({ link, answers: { coming }, change, missing }: QuestionProps) {
  const toggle = (id: number) =>
    change({ coming: coming.includes(id) ? coming.filter((other) => other !== id) : [...coming, id] });
  return (
    <Asked question="coming" missing={missing} className="rsvp-who" legend={t("Who is coming?")}>
      <p className="field-hint">{t("Untick whoever can't make it.")}</p>
      <div className="rsvp-choice">
        {link.guests.map((guest) => (
          <label key={guest.id} className={coming.includes(guest.id) ? "is-checked" : undefined}>
            <input
              type="checkbox"
              name={`coming_${guest.id}`}
              checked={coming.includes(guest.id)}
              onChange={() => toggle(guest.id)}
            />
            <span>{guest.name}</span>
          </label>
        ))}
      </div>
      {coming.length === 0 && (
        <p className="field-hint" role="status">
          {t("Tick at least one of you, or answer above that you can't make it.")}
        </p>
      )}
    </Asked>
  );
}
