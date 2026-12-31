import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";

import { hasDialog } from "@/shared/client/keyboard";
import { useFocusBack } from "@/shared/hooks/useFocusPlace";
import { t, tn } from "@/shared/i18n";

import type { LastView } from "../../hooks/last-view";
import type { LoadedSeating } from "../../hooks/useSeating";
import { namesOf, titleOf, whereNow, wouldFit, comingTo, type PickedParties } from "../../model/picked-parties";
import { freeSeats, tableTitle } from "../../model/seating";

interface BarProps {
  picked: PickedParties;
  seating: LoadedSeating;
}

function TablePicker({
  picked: { parties },
  seating,
  value,
  onPick,
}: BarProps & { value: string; onPick: (id: string) => void }) {
  return (
    <>
      <label className="visually-hidden" htmlFor="seat-picker">
        {t("Table for {name}", { name: namesOf(parties) })}
      </label>
      <select id="seat-picker" value={value} onChange={({ target }) => onPick(target.value)}>
        <option value="">{t("Choose a table…")}</option>
        {seating.tables
          .filter(({ id }) => comingTo(parties, id).length > 0)
          .map((table) => {
            const free = freeSeats(seating.guests, table);
            return (
              <option key={table.id} value={table.id} disabled={!wouldFit(parties, table.id, free)}>
                {tableTitle(table)} · {free > 0 ? tn(free, "{n} free seat", "{n} free seats") : t("full")}
              </option>
            );
          })}
      </select>
    </>
  );
}

/** Someone who picked the guest with a key goes on to the tables; Escape lets go of the guest. */
function useKeyboard(bar: RefObject<HTMLElement | null>, cancel: () => void) {
  useFocusBack();
  useEffect(() => {
    if (document.activeElement?.matches(".party-chip:focus-visible")) bar.current?.querySelector("select")?.focus();
  }, [bar]);
  const onEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "Escape" && !event.defaultPrevented && !hasDialog()) cancel();
  });
  useEffect(() => {
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, []);
}

/** What to do next, in a word. */
function hintFor({ picking }: PickedParties, onPlan: boolean): string | null {
  if (picking === "several") return t("Pick everyone, then their table.");
  if (picking === "one") return onPlan ? t("Tap a table on the plan to seat them.") : null;
  return onPlan
    ? t("Open a table on the plan, then pick who they swap seats with.")
    : t("Pick who they swap seats with.");
}

/** Other ways to pick: more of them, or for one who they swap seats with. */
function PickingButtons({ picked: { parties, picking }, seating, onSeveral }: BarProps & { onSeveral: () => void }) {
  const { togglePicking } = seating;
  return (
    <>
      {parties.length === 1 && (
        <button
          className="button button-secondary"
          type="button"
          aria-pressed={picking === "swap"}
          onClick={() => togglePicking("swap")}
        >
          {t("Swap seats")}
        </button>
      )}
      <button
        className="button button-secondary"
        type="button"
        aria-pressed={picking === "several"}
        onClick={() => {
          togglePicking("several");
          if (picking !== "several") onSeveral();
        }}
      >
        {t("Pick more guests")}
      </button>
    </>
  );
}

/** The guests being seated: choose their table, or take them from the one they have. `onSeveral` once more can be picked. */
export function SeatActionBar({
  shows,
  onSeveral,
  ...bar
}: BarProps & { shows: Pick<LastView, "tab" | "view">; onSeveral: () => void }) {
  const { picked, seating } = bar;
  const { busy, movePicked, clearPicked } = seating;
  const [table, setTable] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useKeyboard(box, clearPicked);
  const hint = hintFor(picked, shows.view === "plan");
  // On a phone's plan a tap on a table seats them, so the bar leaves its list out.
  const isOverPlan = shows.view === "plan" && shows.tab === "tables";
  return (
    <div
      className={`seat-action-bar no-print${isOverPlan ? " on-plan" : ""}`}
      ref={box}
      data-about-row
      role="region"
      aria-label={t("Seat the selected guest")}
    >
      <div className="seat-action-who">
        <strong>{titleOf(picked.parties)}</strong>
        {hint && <span className="seat-action-hint">{hint}</span>}
        <span>{whereNow(picked.parties, seating.tables)}</span>
      </div>
      <div className="seat-action-controls">
        <TablePicker {...bar} value={table} onPick={setTable} />
        <button
          className="button button-primary"
          type="button"
          disabled={busy || !table}
          onClick={() => movePicked(Number(table))}
        >
          {t("Seat")}
        </button>
        {comingTo(picked.parties, null).length > 0 && (
          <button className="button button-secondary" type="button" disabled={busy} onClick={() => movePicked(null)}>
            {t("Unseat")}
          </button>
        )}
        <PickingButtons {...bar} onSeveral={onSeveral} />
        <button className="icon-button" type="button" aria-label={t("Cancel")} onClick={clearPicked}>
          ×
        </button>
      </div>
    </div>
  );
}
