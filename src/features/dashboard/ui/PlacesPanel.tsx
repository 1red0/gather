"use client";

import {
  describePeople,
  placeHeadcounts,
  type PeopleCount,
  type Place,
  type PlaceHeadcount,
} from "@/features/seating/model/seating";
import type { Guest } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { PanelHeading } from "@/shared/ui/Panel";
import { PlaceIcon } from "@/shared/ui/PlaceIcon";
import { PlannerLink } from "@/shared/ui/PlannerLink";

const PLACE_LABEL: Record<Place, string> = { city_hall: "City Hall", church: "Church", restaurant: "Restaurant" };

/** The number, with "4 adults · 2 children" under it when children come too. */
function PeopleCell({ people, label }: { people: PeopleCount; label: string }) {
  return (
    <td data-label={label}>
      <strong>{people.total}</strong>
      {people.children > 0 && <small className="cell-muted">{describePeople(people)}</small>}
    </td>
  );
}

function PlaceRow({ place, coming, awaiting, notComing, invited }: PlaceHeadcount) {
  return (
    <tr>
      <th scope="row">
        <PlaceIcon kind={place} bare />
        {t(PLACE_LABEL[place])}
      </th>
      <PeopleCell people={coming} label={t("Coming")} />
      <PeopleCell people={awaiting} label={t("Awaiting reply")} />
      <PeopleCell people={notComing} label={t("Not coming")} />
      <PeopleCell people={invited} label={t("Invited")} />
    </tr>
  );
}

/** How many people come to each place: guests and the children they bring. */
export function PlacesPanel({ guests }: { guests: Guest[] }) {
  return (
    <section className="insight-panel places-panel">
      <PanelHeading
        eyebrow={t("HEAD COUNT")}
        icon="pin"
        title={t("Who comes where")}
        aside={<PlannerLink href="/event">{t("The event")}</PlannerLink>}
      />
      <div className="table-scroll">
        <table className="places-table">
          <thead>
            <tr>
              <th scope="col">{t("Place")}</th>
              <th scope="col">{t("Coming")}</th>
              <th scope="col">{t("Awaiting reply")}</th>
              <th scope="col">{t("Not coming")}</th>
              <th scope="col">{t("Invited")}</th>
            </tr>
          </thead>
          <tbody>
            {placeHeadcounts(guests).map((count) => (
              <PlaceRow key={count.place} {...count} />
            ))}
          </tbody>
        </table>
      </div>
      <p className="panel-note">
        {t(
          "A plus-one and children come with their guest to every place the guest said yes to. Menus are only for the restaurant.",
        )}
      </p>
    </section>
  );
}
