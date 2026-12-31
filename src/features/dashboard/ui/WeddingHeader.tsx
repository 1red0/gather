"use client";

import type { WeddingDates } from "@/shared/client/event-details";
import type { Guest } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { useCanEdit, usePlanner } from "@/shared/ui/PlannerContext";
import { PlannerLink } from "@/shared/ui/PlannerLink";

import type { Upcoming } from "../model/upcoming";
import { countdown, coupleNames, whatNeedsYou, whenAndWhere } from "../model/wedding-day";

/** Whose wedding it is, how far the day is, and the one thing to know today. */
export function WeddingHeader({
  event,
  guests,
  upcoming,
}: {
  event: WeddingDates;
  guests: Guest[];
  upcoming: Upcoming;
}) {
  const { wedding } = usePlanner();
  const canEdit = useCanEdit();
  const needsYou = whatNeedsYou(upcoming);
  return (
    <section className="insight-panel wedding-header" aria-labelledby="wedding-names">
      <h2 id="wedding-names">{coupleNames(guests, wedding?.name ?? null)}</h2>
      <p className="wedding-when">
        {event.event_date && <strong>{countdown(event.event_date)}</strong>}
        {whenAndWhere(event).map((part) => (
          <span key={part}>{part}</span>
        ))}
        {!event.event_date && canEdit && <PlannerLink href="/event">{t("Choose the wedding date")}</PlannerLink>}
      </p>
      {needsYou && <p className="wedding-next">{needsYou}</p>}
    </section>
  );
}
