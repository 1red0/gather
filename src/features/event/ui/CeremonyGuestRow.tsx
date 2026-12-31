import { choiceLabel } from "@/features/records/model/choices";
import { isSpecialGuest } from "@/features/guests/model/pairs";
import type { CeremonyAnswer } from "@/shared/domain/enums";
import type { ShownGuest } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { BadgeIcon } from "@/shared/ui/Icons";
import { GUEST_ICON } from "@/shared/ui/icon-names";

export const AnswerTag = ({ answer }: { answer: CeremonyAnswer }) => (
  <span className={`answer-tag${answer === "no" ? " is-declined" : ""}`}>
    {answer === "yes" ? t("Coming") : t("Not coming")}
  </span>
);

/** One guest to tick for a ceremony; the couple and godparents always are. */
export function CeremonyGuestRow({
  guest: { name, partner_label, guest_type },
  ticked,
  answer,
  disabled,
  onToggle,
}: {
  guest: ShownGuest;
  ticked: boolean;
  answer: CeremonyAnswer | null;
  disabled: boolean;
  onToggle: () => void;
}) {
  const always = isSpecialGuest(guest_type);
  return (
    <li>
      <label className={ticked ? "is-checked" : undefined}>
        <input type="checkbox" checked={ticked} disabled={disabled || always} onChange={onToggle} />
        <span className="ceremony-guest-name">
          {name}
          {partner_label && <small>{partner_label}</small>}
        </span>
        {answer && <AnswerTag answer={answer} />}
        {always && (
          <span className={`type-badge type-${guest_type}`}>
            <BadgeIcon name={GUEST_ICON[guest_type]} />
            {choiceLabel("guest_type", guest_type)}
          </span>
        )}
      </label>
    </li>
  );
}
