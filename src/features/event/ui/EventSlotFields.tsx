import { isPast } from "@/shared/client/format";
import { CapacityWarning } from "@/features/seating/ui/CapacityWarning";
import type { Guest, Venue } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { DateInput } from "@/shared/ui/DateInput";
import { PlaceIcon } from "@/shared/ui/PlaceIcon";
import { useCanEdit } from "@/shared/ui/PlannerContext";
import { PlannerLink } from "@/shared/ui/PlannerLink";

import { chosenVenue, type Slot, type SlotForm, venuesFor } from "../model/event-form";

/** What the page says about each place. */
const slotTexts = (slot: Slot): { title: string; who: string; choose: string; none: string } =>
  ({
    restaurant: {
      title: t("Party · Restaurant"),
      who: t("Everyone on the guest list."),
      choose: t("Choose a restaurant"),
      none: t("No restaurant yet"),
    },
    church: {
      title: t("Religious ceremony · Church"),
      who: t("Only the guests ticked below."),
      choose: t("Choose a church or a restaurant"),
      none: t("No church yet"),
    },
    city_hall: {
      title: t("Civil ceremony · City Hall"),
      who: t("Only the guests ticked below."),
      choose: t("Choose a City Hall or a restaurant"),
      none: t("No City Hall yet"),
    },
  })[slot];

/** "Vila Lac · 120 guests", so that restaurants can be told apart by how many they hold. */
const optionText = ({ name, venue_type, capacity }: Venue): string =>
  venue_type === "restaurant" && capacity !== null ? `${name} · ${tn(capacity, "{n} guest", "{n} guests")}` : name;

const VenueOptions = ({ venues }: { venues: Venue[] }) =>
  venues.map((venue) => (
    <option key={venue.id} value={String(venue.id)}>
      {optionText(venue)}
    </option>
  ));

function VenueField({
  value,
  options: { own, restaurants },
  empty,
  onChange,
}: {
  value: string;
  options: ReturnType<typeof venuesFor>;
  /** The first choice: none. */
  empty: string;
  onChange: (id: string) => void;
}) {
  const canEdit = useCanEdit();
  return (
    <label className="form-field is-wide">
      <span>{t("Venue")}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{empty}</option>
        <VenueOptions venues={own} />
        {restaurants.length > 0 && (
          <optgroup label={t("At a restaurant")}>
            <VenueOptions venues={restaurants} />
          </optgroup>
        )}
      </select>
      {canEdit && own.length + restaurants.length === 0 && (
        <small className="field-hint">
          <PlannerLink href="/venues">{t("Add one on the Venues page, with this venue type.")}</PlannerLink>
        </small>
      )}
    </label>
  );
}

const afterPartyText = (slot: Slot): string =>
  slot === "church"
    ? t("The religious ceremony is after the party. Is that right?")
    : t("The civil ceremony is after the party. Is that right?");

/** What looks odd or is still missing about a place. */
function Notices({
  slot,
  form,
  venue,
  afterParty,
}: {
  slot: Slot;
  form: SlotForm;
  venue: Venue | undefined;
  afterParty: boolean;
}) {
  const cantBeFound = venue !== undefined && !venue.address && !venue.map_url;
  return (
    <>
      {isPast(form.date) && (
        <p className="inline-notice" role="status">
          {slot === "restaurant"
            ? t("This day has passed: guests can't answer on their links any more. Is the date right?")
            : t("This day has passed. Is the date right?")}
        </p>
      )}
      {afterParty && (
        <p className="inline-notice" role="status">
          {afterPartyText(slot)}
        </p>
      )}
      {cantBeFound && (
        <p className="inline-notice is-quiet">
          {t("This venue has no address or map link yet. Add them on the Venues page so guests can find it.")}
        </p>
      )}
    </>
  );
}

/** The date, time and venue of one place. */
export function EventSlotFields({
  slot,
  form,
  venues,
  guests,
  afterParty,
  onChange,
}: {
  slot: Slot;
  form: SlotForm;
  venues: Venue[];
  /** Everyone on the list: all of them are invited to the restaurant. */
  guests: Guest[];
  /** This ceremony is only after the party. */
  afterParty: boolean;
  onChange: (values: Partial<SlotForm>) => void;
}) {
  const canEdit = useCanEdit();
  const { title, who, choose, none } = slotTexts(slot);
  const options = venuesFor(slot, venues);
  const venue = chosenVenue(form, venues);
  return (
    <fieldset className={`event-slot is-${slot}`}>
      <legend>
        <PlaceIcon kind={slot} />
        {title}
      </legend>
      <p className="field-hint">{who}</p>
      <div className="form-grid">
        <label className="form-field">
          <span>{t("Date")}</span>
          <DateInput value={form.date} onChange={(date) => onChange({ date })} />
          {slot !== "restaurant" && <small className="field-hint">{t("Empty: the same day as the party.")}</small>}
        </label>
        <label className="form-field">
          <span>{t("Time")}</span>
          <input type="time" value={form.time} onChange={(event) => onChange({ time: event.target.value })} />
        </label>
        <VenueField
          value={form.venue_id}
          options={options}
          empty={options.own.length + options.restaurants.length ? choose : none}
          onChange={(venue_id) => onChange({ venue_id })}
        />
      </div>
      {slot === "restaurant" && venue && <CapacityWarning venue={venue} guests={guests} />}
      {canEdit && <Notices slot={slot} form={form} venue={venue} afterParty={afterParty} />}
    </fieldset>
  );
}
