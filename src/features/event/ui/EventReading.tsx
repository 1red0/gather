import type { Ceremony } from "@/shared/domain/enums";
import { CEREMONIES } from "@/shared/domain/enums";
import type { Guest } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { InvitationPlaces } from "@/shared/ui/EventInfo";

import { answerOf, attending, inListOrder, isTicked } from "../model/ceremony-guests";
import type { EventData } from "../model/event-data";
import { invitationPreview, toForm } from "../model/event-form";
import { AnswerTag } from "./CeremonyGuestRow";
import { CeremonyPanel } from "./CeremonyPanel";

/** Who comes to a ceremony, by name. */
function CeremonyNames({ ceremony, guests }: { ceremony: Ceremony; guests: Guest[] }) {
  const title = ceremony === "church" ? t("Coming to the church") : t("Coming to City Hall");
  const picked = attending(guests, ceremony);
  const invited = inListOrder(guests).filter((guest) => isTicked(guest, picked));
  return (
    <CeremonyPanel
      ceremony={ceremony}
      title={title}
      note={tn(invited.length, "{n} person invited", "{n} people invited")}
    >
      <ul className="ceremony-names">
        {invited.map((guest) => {
          const answer = answerOf(guest, ceremony);
          return (
            <li key={guest.id}>
              {guest.name}
              {answer && <AnswerTag answer={answer} />}
            </li>
          );
        })}
      </ul>
    </CeremonyPanel>
  );
}

/** The event for those who may only look: the day in words, then who comes to each ceremony. */
export function EventReading({ event, venues, guests }: EventData) {
  const places = invitationPreview(toForm(event), venues);
  const hasAny = places.some((place) => place.date || place.time || place.location_name);
  return (
    <>
      <section className="insight-panel event-reading" aria-label={t("When and where")}>
        {hasAny ? <InvitationPlaces places={places} /> : <p className="panel-empty">{t("Nothing is set yet.")}</p>}
      </section>
      <div className="ceremony-guests-grid">
        {CEREMONIES.filter((ceremony) => places.some(({ kind }) => kind === ceremony)).map((ceremony) => (
          <CeremonyNames key={ceremony} ceremony={ceremony} guests={guests} />
        ))}
      </div>
    </>
  );
}
