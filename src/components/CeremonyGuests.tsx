"use client";

import { useMemo, useState } from "react";

import { api, type ApiRecord } from "@/lib/client/api";
import { matchesSearch } from "@/lib/client/guest-search";
import { choiceLabel, findPartner, isCouple, isSpecialGuest, partnerLabel } from "@/lib/client/resources";
import { countPeople, describePeople } from "@/lib/client/seating";
import { t, tn, tServer } from "@/lib/i18n";

import { PlaceIcon } from "./EventInfo";
import { BadgeIcon, GUEST_ICON } from "./Icons";
import { useCanEdit } from "./PlannerContext";
import { useToast } from "./Toast";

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
const rank = (guest: ApiRecord) => (isCouple(guest.guest_type) ? 0 : guest.guest_type === "godparent" ? 1 : 2);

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
  guests: ApiRecord[];
  onSaved: (saved: ApiRecord[]) => void;
}) {
  const showToast = useToast();
  const canEdit = useCanEdit();
  const column = COLUMN[ceremony];
  const stored = useMemo(
    () => new Set(guests.filter((guest) => guest[column]).map((guest) => guest.id)),
    [guests, column],
  );
  const [picked, setPicked] = useState<Set<number>>(stored);
  const [search, setSearch] = useState("");
  const [onlyPicked, setOnlyPicked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        .map((guest): ApiRecord => ({ ...guest, partner_label: partnerLabel(guest, guests) }))
        .sort((a, b) => rank(a) - rank(b) || String(a.name).localeCompare(String(b.name))),
    [guests],
  );
  const shown = sorted.filter(
    (guest) =>
      matchesSearch(String(guest.name), search) &&
      (!onlyPicked || picked.has(guest.id) || isSpecialGuest(guest.guest_type)),
  );
  const count = guests.filter((guest) => picked.has(guest.id) || isSpecialGuest(guest.guest_type)).length;
  // Children come along with their guest: they count among those coming.
  const coming = countPeople(guests.filter((guest) => guest[column] && guest[ANSWER[ceremony]] === "yes"));
  const confirmed = coming.children ? `${coming.total} (${describePeople(coming)})` : String(coming.total);
  const declined = guests.filter((guest) => guest[column] && guest[ANSWER[ceremony]] === "no").length;
  const changed = currentKey !== idsKey(picked);

  // A guest and their plus-one are ticked and unticked together.
  function toggle(guest: ApiRecord) {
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

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const saved = await api<ApiRecord[]>("/api/v1/event/ceremony-guests", {
        method: "PUT",
        body: { ceremony, guest_ids: [...picked] },
      });
      onSaved(saved);
      showToast(ceremony === "church" ? t("Church guest list saved.") : t("City Hall guest list saved."));
    } catch (saveError) {
      setError(tServer((saveError as Error).message) || t("Could not save these details."));
    } finally {
      setSaving(false);
    }
  }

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
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
