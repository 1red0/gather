/** A venue's columns in the list of venues: what it is, what it costs, how to reach it. */
import type { ReactNode } from "react";

import { drinksDifference, drinksPrice } from "../model/restaurant-prices";
import { choiceLabel } from "@/features/records/model/choices";
import type { VenueChoice } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";

import { PlaceIcon } from "@/shared/ui/PlaceIcon";
import { NavIcon } from "@/shared/ui/Icons";
import { Cell, Muted, WebLink } from "@/features/records/ui/ListCells";
import { usePlanner } from "@/shared/ui/PlannerContext";

/** One line of a list of prices: what it is for, and how much. */
const PriceLine = ({ label, children }: { label: string; children: ReactNode }) => (
  <span>
    <small>{label}</small>
    {children}
  </span>
);

function SummaryCell({ venue, badge }: { venue: VenueChoice; badge?: ReactNode }) {
  return (
    <div className="venue-main-cell">
      <PlaceIcon kind={venue.venue_type} />
      <div>
        <strong>{venue.name}</strong>
        <span className={`type-badge venue-type-badge type-${venue.venue_type}`}>
          {choiceLabel("venue_type", venue.venue_type)}
        </span>
        <span>{venue.address || t("Address not set")}</span>
        <WebLink className="venue-map-link" url={venue.map_url}>
          {t("Open in maps")}
        </WebLink>
        {badge}
      </div>
    </div>
  );
}

/** Church and City Hall: their fees, never menus or drinks. */
function FeesCell({ venue }: { venue: VenueChoice }) {
  const { formatMoney } = usePlanner();
  if (!venue.fees.length) return <Muted>{t("No fees")}</Muted>;
  return (
    <div className="venue-detail-list">
      {venue.fees.map((fee, index) => (
        <PriceLine key={index} label={fee.name}>
          {formatMoney(fee.amount)}
        </PriceLine>
      ))}
    </div>
  );
}

/** The menus: the first two always, the others once they have a price of their own. */
function MenuPrices({ venue }: { venue: VenueChoice }) {
  const { formatMoney } = usePlanner();
  const { price_menu_standard: standard, price_menu_vegetarian: vegetarian } = venue;
  const fallback = <em>{standard === null ? t("Not set") : t("Same as standard")}</em>;
  const others = [
    [t("Children"), venue.price_menu_child],
    [t("Children · vegetarian"), venue.price_menu_child_vegetarian],
    [t("Vendor teams"), venue.price_menu_vendor],
  ] as const;
  return (
    <>
      <PriceLine label={t("Standard")}>{standard === null ? <em>{t("Not set")}</em> : formatMoney(standard)}</PriceLine>
      <PriceLine label={t("Vegetarian")}>{vegetarian === null ? fallback : formatMoney(vegetarian)}</PriceLine>
      {others.map(
        ([label, price]) =>
          price !== null && (
            <PriceLine key={label} label={label}>
              {formatMoney(price)}
            </PriceLine>
          ),
      )}
    </>
  );
}

function DrinksPrices({ venue, confirmedGuests }: { venue: VenueChoice; confirmedGuests: number }) {
  const { formatMoney } = usePlanner();
  const drinks = drinksPrice(venue, confirmedGuests);
  return (
    <>
      <PriceLine label={t("Drinks")}>
        {venue.price_drinks === null ? <em>{t("Not set")}</em> : formatMoney(venue.price_drinks)}
      </PriceLine>
      <span className={`venue-mode-badge${drinks.estimated ? " is-estimate" : ""}`}>
        {drinks.estimated ? t("Estimated average") : t("Fixed open bar")} · {t("per person")}
      </span>
      {drinks.final != null && <PriceLine label={t("Drinks, final price")}>{formatMoney(drinks.final)}</PriceLine>}
      {drinks.realPerPerson != null && (
        <PriceLine label={t("Drinks, real price per person")}>
          {formatMoney(drinks.realPerPerson)}
          <em className="venue-drinks-difference">{drinksDifference(drinks, formatMoney)}</em>
        </PriceLine>
      )}
    </>
  );
}

/** An address too long for its column breaks before the @, not in its last letters. */
const EmailText = ({ email }: { email: string }) => {
  const at = email.lastIndexOf("@");
  return (
    <span>
      {email.slice(0, at)}
      <wbr />
      {email.slice(at)}
    </span>
  );
};

function ContactCell({ venue }: { venue: VenueChoice }) {
  const contacts = (
    [
      ["mail", venue.contact_email],
      ["phone", venue.contact_phone],
      ["web", venue.contact_website],
    ] as const
  ).filter(([, contact]) => contact);
  if (!contacts.length) return <Muted>{t("No contact details")}</Muted>;
  return (
    <div className="venue-contact-list">
      {contacts.map(([icon, contact]) => (
        <span key={icon}>
          <NavIcon name={icon} />
          {icon === "mail" ? <EmailText email={contact ?? ""} /> : contact}
        </span>
      ))}
    </div>
  );
}

interface VenueCellProps {
  venue: VenueChoice;
  field: string;
  confirmedGuests: number;
  badge?: ReactNode;
}

export function VenueCell({ venue, field, confirmedGuests, badge }: VenueCellProps) {
  switch (field) {
    case "venue_summary":
      return <SummaryCell venue={venue} badge={badge} />;
    case "capacity":
      return venue.capacity === null ? <Muted /> : tn(venue.capacity, "{n} guest", "{n} guests");
    case "venue_pricing":
      if (venue.venue_type !== "restaurant") return <FeesCell venue={venue} />;
      return (
        <div className="venue-detail-list">
          <MenuPrices venue={venue} />
          <DrinksPrices venue={venue} confirmedGuests={confirmedGuests} />
        </div>
      );
    case "contact_summary":
      return <ContactCell venue={venue} />;
    default:
      return <Cell record={venue} field={field} />;
  }
}
