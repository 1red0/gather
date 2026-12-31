"use client";

import { useCallback, useMemo } from "react";

import { resource } from "@/features/records/model/resources";
import { api, listAll } from "@/shared/client/api";
import { findDeleteEntry } from "@/shared/client/undo";
import { compareTables } from "@/shared/domain/enums";
import type { SeatingTable, ShownGuest } from "@/shared/domain/records";
import { useToastAction } from "@/shared/hooks/useAction";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { useOnReturn } from "@/shared/hooks/useOnReturn";
import { t, tn } from "@/shared/i18n";

import { buildParties } from "../model/seating";
import { useSeatMoves } from "./useSeatMoves";
import { useUndoSteps } from "./useUndoSteps";

const NOT_YET: { tables: SeatingTable[] | null; guests: ShownGuest[] } = { tables: null, guests: [] };

async function loadSeating() {
  const [tables, guests] = await Promise.all([listAll("tables"), listAll("guests")]);
  return { tables: tables.sort(compareTables), guests };
}

/** The tables, who sits where, and moving guests between them. */
export function useSeating() {
  const { data, setData, error, reload, loads } = useLoaded(loadSeating, t("Could not load the seating plan."));
  useOnReturn(reload);
  const { tables, guests } = data ?? NOT_YET;
  const parties = useMemo(() => buildParties(guests), [guests]);
  const { busy, run } = useToastAction();
  const steps = useUndoSteps(reload);
  const seats = useSeatMoves({ tables: tables ?? [], guests, parties, run, sayUndo: steps.say, reload });
  const setTables = useCallback(
    (change: (tables: SeatingTable[]) => SeatingTable[]) =>
      setData((current) => current && { ...current, tables: change(current.tables) }),
    [setData],
  );

  /** Deleted at once; the message offers Undo instead of asking first. */
  async function deleteTable(table: SeatingTable) {
    const seated = parties.filter(({ tableId }) => tableId === table.id).reduce((sum, { seats }) => sum + seats, 0);
    const deleted = resource("tables").phrases.deleted;
    const message = seated
      ? `${deleted} ${tn(seated, "{n} guest from it has no table now.", "{n} guests from it have no table now.")}`
      : deleted;
    await run(async () => {
      await api(`/api/v1/tables/${table.id}`, { method: "DELETE" });
      if (seats.picked?.parties.some(({ tableId }) => tableId === table.id)) seats.clearPicked();
      reload();
      steps.say(message, await findDeleteEntry(table.id));
    }, t("Could not delete this item."));
  }

  return {
    tables,
    guests,
    parties,
    error,
    reload,
    /** Counts how often the page has loaded. */
    loads,
    setTables,
    /** What was changed here, to take back and do again. */
    steps,
    busy,
    ...seats,
    deleteTable: (table: SeatingTable) => void deleteTable(table),
  };
}

export type SeatingData = ReturnType<typeof useSeating>;
/** The same once the tables have loaded. */
export type LoadedSeating = SeatingData & { tables: SeatingTable[] };
