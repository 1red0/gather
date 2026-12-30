import { t } from "@/shared/i18n";

import type { SeatingData } from "../../hooks/useSeating";
import { isWaiting, seatsNeeded } from "../../model/seating";
import { PartyList } from "./PartyList";

/** On a phone, over the plan: who still has no table, to pick the next one without leaving the plan. */
export function NextGuests({ seating }: { seating: SeatingData }) {
  const waiting = seating.parties.filter((party) => isWaiting(party) && !party.locked);
  if (!waiting.length) return null;
  return (
    <section className="next-guests no-print" aria-label={t("Not seated")}>
      <strong>
        {t("Not seated")} <span className="count-pill">{seatsNeeded(waiting)}</span>
      </strong>
      <PartyList parties={waiting} selected={null} onPick={seating.pickParty} canEdit empty={null} />
    </section>
  );
}
