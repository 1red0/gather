import { t } from "@/shared/i18n";

import type { RsvpLink } from "../../model/rsvp-link";
import { phaseOf } from "../../model/wedding-day";

/** The phone to call with questions, when the couple wrote one; not once the wedding is over. */
export function Questions({ link }: { link: RsvpLink }) {
  const phone = link.questions_phone;
  if (!phone || phaseOf(link) === "after") return null;
  return (
    <p className="rsvp-questions">
      {t("Questions? Call us:")} <a href={`tel:${phone.replaceAll(/[^+\d]/g, "")}`}>{phone}</a>
    </p>
  );
}
