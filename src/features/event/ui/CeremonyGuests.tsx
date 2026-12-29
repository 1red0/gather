"use client";

import type { Guest, ShownGuest } from "@/shared/domain/records";
import { useMemo, useState } from "react";

import { api } from "@/shared/client/api";
import { matchesSearch } from "@/features/guests/model/guest-search";
import { choiceLabel } from "@/features/records/model/choices";
import { findPartner, isCouple, isSpecialGuest, partnerLabel } from "@/features/guests/model/pairs";
import { countPeople, describePeople } from "@/features/seating/model/seating";
import { t, tn } from "@/shared/i18n";

import { PlaceIcon } from "@/shared/ui/PlaceIcon";
import { BadgeIcon, GUEST_ICON } from "@/shared/ui/Icons";
import { useCanEdit } from "@/shared/ui/PlannerContext";
import { useToast } from "@/shared/ui/Toast";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { useAction } from "@/shared/hooks/useAction";

export type Ceremony = "church" | "city_hall";

const COLUMN: Record<Ceremony, "attends_church" | "attends_city_hall"> = {
  church: "attends_church",
  city_hall: "attends_city_hall",
};
const ANSWER: Record<Ceremony, "church_answer" | "city_hall_answer"> = {
  church: "church_answer",
  city_hall: "city_hall_answer",
};

/** The couple first, then godparents, then everyone else by name. */
const rank = (guest: Guest) => (isCouple(guest.guest_type) ? 0 : guest.guest_type === "godparent" ? 1 : 2);

/** The same text for the same guests, whatever order they were picked in. */
const idsKey = (ids: Iterable<number>) => [...ids].sort((a, b) => a - b).join(",");

/**
 * Who comes to one ceremony: a checklist of every guest. Everyone comes to
 * the restaurant; here the planner ticks the few who also come to the church
 * or City Hall, then saves the whole list at once. The couple and godparents are always ticked.
 */
export function CeremonyGuests({
  ceremony,
  guests,
  onSaved,
}: {
  ceremony: Ceremony;
  guests: Guest[];
  onSaved: (saved: Guest[]) => void;
}) {
  const showToast = useToast();
  const { busy: saving, error, run } = useAction();
  const canEdit = useCanEdit();
  const column = COLUMN[ceremony];
  const stored = useMemo(
    () => new Set(guests.filter((guest) => guest[column]).map((guest) => guest.id)),
    [guests, column],
  );
  const [picked, setPicked] = useState<Set<number>>(stored);
  const [search, setSearch] = useState("");
  const [onlyPicked, setOnlyPicked] = useState(false);

  // Start over from the stored list when it changes (after saving, or an edit elsewhere).
  const [storedKey, setStoredKey] = useState(() => idsKey(stored));
  const currentKey = idsKey(stored);
  if (currentKey !== storedKey) {
    setStoredKey(currentKey);
    setPicked(stored);
  }

  const sorted = useMemo(
    () =>
      guests
        .map((guest): ShownGuest => ({ ...guest, partner_label: partnerLabel(guest, guests) }))
        .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)),
    [guests],
  );
  const shown = sorted.filter(
    (guest) =>
      matchesSearch(guest.name, search) && (!onlyPicked || picked.has(guest.id) || isSpecialGuest(guest.guest_type)),
  );
  const count = guests.filter((guest) => picked.has(guest.id) || isSpecialGuest(guest.guest_type)).length;
  // Children come along with their guest: they count among those coming.
  const coming = countPeople(guests.filter((guest) => guest[column] && guest[ANSWER[ceremony]] === "yes"));
  const confirmed = coming.children ? `${coming.total} (${describePeople(coming)})` : String(coming.total);
  const declined = guests.filter((guest) => guest[column] && guest[ANSWER[ceremony]] === "no").length;
  const changed = currentKey !== idsKey(picked);

  // A guest and their plus-one are ticked and unticked together.
  function toggle(guest: Guest) {
    const partner = findPartner(guest, guests);
    setPicked((current) => {
      const next = new Set(current);
      const on = !next.has(guest.id);
      for (const id of partner ? [guest.id, partner.id] : [guest.id]) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  const save = () =>
    run(async () => {
      const saved = await api<Guest[]>("/api/v1/event/ceremony-guests", {
        method: "PUT",
        body: { ceremony, guest_ids: [...picked] },
      });
      onSaved(saved);
      showToast(ceremony === "church" ? t("Church guest list saved.") : t("City Hall guest list saved."));
    }, t("Could not save these details."));

  const title = ceremony === "church" ? t("Coming to the church") : t("Coming to City Hall");
  return (
    <section className={`insight-panel ceremony-guests is-${ceremony}`} aria-label={title}>
      <div className="ceremony-guests-heading">
        <div>
          <h2>
            <PlaceIcon kind={ceremony} />
            {title}
          </h2>
          <p className="field-hint">
            {tn(count, "{n} guest ticked", "{n} guests ticked")} ·{" "}
            {t("{yes} confirmed, {no} not coming", { yes: confirmed, no: declined })}
            <br />
            {t("A plus-one comes along with their guest.")}
          </p>
        </div>
        {canEdit && (
          <button
            className="button button-primary"
            type="button"
            disabled={!changed || saving}
            aria-busy={saving}
            onClick={save}
          >
            {saving ? t("Saving...") : t("Save list")}
          </button>
        )}
      </div>
      <div className="ceremony-guests-tools">
        <label className="search-box">
          <span className="search-icon" aria-hidden="true" />
          <span className="visually-hidden">{t("Find a guest")}</span>
          <input
            type="search"
            placeholder={t("Type a name…")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="checkbox-inline">
          <input type="checkbox" checked={onlyPicked} onChange={(event) => setOnlyPicked(event.target.checked)} />
          <span>{t("Only ticked")}</span>
        </label>
      </div>
      {guests.length === 0 ? (
        <p className="panel-empty">{t("No guests yet")}</p>
      ) : (
        <ul className="ceremony-guest-list">
          {shown.map((guest) => {
            // The couple and godparents are always at both ceremonies.
            const couple = isSpecialGuest(guest.guest_type);
            return (
              <li key={guest.id}>
                <label className={picked.has(guest.id) || couple ? "is-checked" : undefined}>
                  <input
                    type="checkbox"
                    checked={couple || picked.has(guest.id)}
                    disabled={!canEdit || couple || saving}
                    onChange={() => toggle(guest)}
                  />
                  <span className="ceremony-guest-name">
                    {guest.name}
                    {guest.partner_label && <small>{guest.partner_label}</small>}
                  </span>
                  {guest[column] && guest[ANSWER[ceremony]] && (
                    <span className={`answer-tag${guest[ANSWER[ceremony]] === "no" ? " is-declined" : ""}`}>
                      {guest[ANSWER[ceremony]] === "yes" ? t("Confirmed") : t("Not coming")}
                    </span>
                  )}
                  {guest.guest_type === "godparent" || couple ? (
                    <span className={`type-badge type-${guest.guest_type}`}>
                      <BadgeIcon name={GUEST_ICON[guest.guest_type]} />
                      {choiceLabel("guest_type", guest.guest_type)}
                    </span>
                  ) : null}
                </label>
              </li>
            );
          })}
          {shown.length === 0 && <li className="panel-empty">{t("No matching guest")}</li>}
        </ul>
      )}
      {changed && <p className="field-hint">{t("Not saved yet.")}</p>}
      <ErrorMessage error={error} />
    </section>
  );
}
