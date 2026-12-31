"use client";

import { useMemo, useState } from "react";

import { listAll, type ApiRecord } from "@/shared/client/api";
import type { Guest } from "@/shared/domain/records";
import { useErrorToast, useLoaded } from "@/shared/hooks/useLoaded";
import { t, tn } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { ConfirmDialog } from "@/shared/ui/SmallDialog";

import type { GuestPicks } from "../../hooks/useGuestPicks";
import { changeGroups } from "../../model/picked-choices";

const loadTables = () => listAll("tables");

/** One select for everything that can be changed, applied with its button. */
function ChangePicker({ picks, guests }: { picks: GuestPicks; guests: Guest[] }) {
  const { data: tables, error } = useLoaded(loadTables, t("Could not load existing tables."));
  useErrorToast(error);
  const groups = useMemo(() => changeGroups(tables ?? [], guests), [tables, guests]);
  const [chosen, setChosen] = useState("");
  const option = groups.flatMap(({ options }) => options).find(({ change }) => JSON.stringify(change) === chosen);
  return (
    <>
      <select aria-label={t("What to change")} value={chosen} onChange={(event) => setChosen(event.target.value)}>
        <option value="">{t("Choose what to change…")}</option>
        {groups.map(({ label, options }) => (
          <optgroup key={label} label={label}>
            {options.map((one) => (
              <option key={one.label} value={JSON.stringify(one.change)}>
                {one.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <button
        className="button button-primary"
        type="button"
        disabled={!option || picks.count === 0}
        aria-busy={picks.busy}
        onClick={() => option && !picks.busy && void picks.change(option)}
      >
        {t("Apply")}
      </button>
    </>
  );
}

/** Starts picking several guests, for whoever may change them. */
export function PickGuestsButton({ picks, hasGuests }: { picks: GuestPicks; hasGuests: boolean }) {
  const { canEdit } = usePlanner();
  return canEdit && hasGuests && !picks.on ? (
    <button className="button button-secondary" type="button" onClick={picks.start}>
      {t("Pick guests")}
    </button>
  ) : null;
}

/** Under the list while guests are being picked: how many, and what to do with them. */
export function PickedBar({ picks, guests, shown }: { picks: GuestPicks; guests: Guest[]; shown: ApiRecord[] }) {
  const [erasing, setErasing] = useState(false);
  const { count } = picks;
  const free = shown.filter(picks.canPick);
  const hasAll = free.every(({ id }) => picks.has(id));
  return (
    <div className="picked-bar no-print" role="region" aria-label={t("Change the picked guests")}>
      <div className="picked-count">
        <strong role="status">
          {count > 0 ? tn(count, "{n} guest picked", "{n} guests picked") : t("Tick guests in the list")}
        </strong>
        <button
          className="link-button"
          type="button"
          onClick={() => (hasAll ? picks.pickNone() : picks.pickAll(shown))}
        >
          {hasAll ? t("Pick none") : t("Pick all {n}", { n: free.length })}
        </button>
      </div>
      <div className="picked-controls">
        <ChangePicker picks={picks} guests={guests} />
        <button
          className="button button-secondary discard-button"
          type="button"
          disabled={count === 0}
          onClick={() => setErasing(true)}
        >
          {t("Delete")}
        </button>
        <button className="icon-button" type="button" aria-label={t("Close")} title={t("Close")} onClick={picks.stop}>
          ×
        </button>
      </div>
      {erasing && (
        <ConfirmDialog
          title={tn(count, "Delete {n} guest?", "Delete {n} guests?")}
          text={t(
            "Everything about them is erased, from the history too. This can't be undone. A plus-one you haven't picked stays on the list.",
          )}
          action={t("Delete permanently")}
          danger
          onConfirm={picks.erase}
          onClose={() => setErasing(false)}
        />
      )}
    </div>
  );
}
