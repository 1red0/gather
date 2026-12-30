import { t } from "@/shared/i18n";

import type { RsvpLink } from "../../model/rsvp-link";

/** Whose wedding it is, above the greeting: a link from an unknown number has to say so. */
export const WhoInvites = ({ link: { couple } }: { link: RsvpLink }) =>
  couple ? (
    <p className="rsvp-couple">{t("{names} invite you", { names: couple })}</p>
  ) : (
    <p className="eyebrow">{t("YOU'RE INVITED")}</p>
  );
