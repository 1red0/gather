"use client";

import { useState } from "react";

import { choiceLabel } from "@/features/records/model/choices";
import { PhoneActions } from "@/features/records/ui/ContactLinks";
import type { WeddingDates } from "@/shared/client/event-details";
import type { PlannerData } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { SearchBox } from "@/shared/ui/SearchBox";

import { ceremonyLines, type FoundGuest, lookUpGuests, menusLine } from "../model/at-a-glance";
import type { GuestTotals } from "../model/guest-totals";

const Found = ({ found: { guest, table, mates } }: { found: FoundGuest }) => (
  <li>
    <p className="found-name">
      <strong>{guest.name}</strong>
      <span>{choiceLabel("rsvp_status", guest.rsvp_status)}</span>
    </p>
    <p>{table ?? t("No table")}</p>
    {mates.length > 0 && <p className="found-mates">{t("Sits with {names}", { names: mates.join(", ") })}</p>}
    {guest.phone && (
      <p>
        {guest.phone}
        <PhoneActions phone={guest.phone} />
      </p>
    )}
  </li>
);

/** Someone's answer, table and phone, from a part of their name. */
function FindSomeone({ guests, tables }: Pick<PlannerData, "guests" | "tables">) {
  const [query, setQuery] = useState("");
  const found = lookUpGuests(guests, tables, query);
  return (
    <>
      <SearchBox label={t("Find someone")} placeholder={t("Type a name")} value={query} onChange={setQuery} />
      <div role="status">
        {query.trim() && !found.length && <p className="field-hint">{t("Nobody on the list has this name.")}</p>}
        {found.length > 0 && (
          <ul className="found-guests">
            {found.map((one) => (
              <Found key={one.guest.id} found={one} />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

/** The start of the page for those who may only look: a guest's table, the ceremonies, the menus, what is left to pay. */
export function AtAGlance({
  data: { guests, tables },
  event,
  totals,
  leftToPay,
}: {
  data: PlannerData;
  event: WeddingDates;
  totals: GuestTotals;
  /** In RON. */
  leftToPay: number;
}) {
  const { canEdit, seesBudget, formatMoney } = usePlanner();
  if (canEdit) return null;
  const menus = menusLine(totals.confirmed);
  const lines = [
    ...ceremonyLines(event),
    ...(menus ? [{ name: t("Confirmed menu counts"), text: menus }] : []),
    ...(seesBudget ? [{ name: t("Left to pay"), text: formatMoney(leftToPay) }] : []),
  ];
  return (
    <section className="insight-panel at-a-glance" aria-labelledby="find-someone">
      <h2 id="find-someone">{t("Find someone")}</h2>
      <FindSomeone guests={guests} tables={tables} />
      {lines.length > 0 && (
        <dl className="record-lines">
          {lines.map(({ name, text }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
