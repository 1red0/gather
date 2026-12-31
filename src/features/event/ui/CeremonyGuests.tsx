"use client";

import { useMemo, useState } from "react";

import { matchesSearch } from "@/features/guests/model/guest-search";
import { everyoneComes, isSpecialGuest } from "@/features/guests/model/pairs";
import { api } from "@/shared/client/api";
import { CEREMONY_COLUMN, type Ceremony } from "@/shared/domain/enums";
import type { Guest } from "@/shared/domain/records";
import { useAction } from "@/shared/hooks/useAction";
import { t, tn } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { PlaceIcon } from "@/shared/ui/PlaceIcon";
import { useCanEdit } from "@/shared/ui/PlannerContext";
import { useToast } from "@/shared/ui/Toast";

import { useCeremonyPicks } from "../hooks/useCeremonyPicks";
import { answerOf, countAnswers, inListOrder, isInGroup, isTicked } from "../model/ceremony-guests";
import { CeremonyGuestRow } from "./CeremonyGuestRow";
import { CeremonyGuestTools, type Shown } from "./CeremonyGuestTools";

const texts = (ceremony: Ceremony) =>
  ceremony === "church"
    ? { title: t("Coming to the church"), saved: t("Church guest list saved.") }
    : { title: t("Coming to City Hall"), saved: t("City Hall guest list saved.") };

/** What the ticks mean for whoever is added later (see everyoneComes). */
const ForNewGuests = ({ guests, ceremony }: { guests: Guest[]; ceremony: Ceremony }) =>
  everyoneComes(guests, CEREMONY_COLUMN[ceremony]) && (
    <>
      <br />
      {t("Everyone is ticked, so the form for a new guest starts ticked too.")}
    </>
  );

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
  const { picked, changed, toggle, tickAll } = useCeremonyPicks(guests, ceremony);
  const [shown, setShown] = useState<Shown>({ search: "", group: "", onlyTicked: false });
  const sorted = useMemo(() => inListOrder(guests), [guests]);
  const { title, saved: savedText } = texts(ceremony);

  const save = () =>
    run(async () => {
      const body = { ceremony, guest_ids: [...picked] };
      onSaved(await api<Guest[]>("/api/v1/event/ceremony-guests", { method: "PUT", body }));
      showToast(savedText);
    }, t("Could not save these details."));

  const matching = sorted.filter(
    (guest) =>
      matchesSearch(guest.name, shown.search) &&
      isInGroup(guest, shown.group) &&
      (!shown.onlyTicked || isTicked(guest, picked)),
  );
  const free = matching.filter(({ guest_type }) => !isSpecialGuest(guest_type));
  const ticked = guests.filter((guest) => isTicked(guest, picked)).length;
  return (
    <section className={`insight-panel ceremony-guests is-${ceremony}`} aria-label={title}>
      <div className="ceremony-guests-heading">
        <div>
          <h2>
            <PlaceIcon kind={ceremony} />
            {title}
          </h2>
          <p className="field-hint">
            {tn(ticked, "{n} guest ticked", "{n} guests ticked")} ·{" "}
            {t("{yes} confirmed, {no} not coming", countAnswers(guests, ceremony))}
            <br />
            {t("A plus-one comes along with their guest.")}
            <ForNewGuests guests={guests} ceremony={ceremony} />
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
      <CeremonyGuestTools
        shown={shown}
        onChange={setShown}
        count={free.length}
        allTicked={free.every(({ id }) => picked.has(id))}
        onTickAll={canEdit && !saving ? (ticked) => tickAll(free, ticked) : undefined}
      />
      {guests.length === 0 ? (
        <p className="panel-empty">{t("No guests yet")}</p>
      ) : (
        <ul className="ceremony-guest-list">
          {matching.map((guest) => (
            <CeremonyGuestRow
              key={guest.id}
              guest={guest}
              ticked={isTicked(guest, picked)}
              answer={answerOf(guest, ceremony)}
              disabled={!canEdit || saving}
              onToggle={() => toggle(guest)}
            />
          ))}
          {matching.length === 0 && <li className="panel-empty">{t("No matching guest")}</li>}
        </ul>
      )}
      {changed && <p className="field-hint">{t("Not saved yet.")}</p>}
      <ErrorMessage error={error} />
    </section>
  );
}
