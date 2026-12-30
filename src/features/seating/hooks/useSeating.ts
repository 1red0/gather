"use client";

import { useCallback, useMemo, useState } from "react";

import { resource } from "@/features/records/model/resources";
import { api, listAll } from "@/shared/client/api";
import { failedWith } from "@/shared/client/error-text";
import { findChangeEntry, findDeleteEntry } from "@/shared/client/undo";
import { compareTables } from "@/shared/domain/enums";
import type { SeatingTable, ShownGuest } from "@/shared/domain/records";
import { useToastAction } from "@/shared/hooks/useAction";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { useOnReturn } from "@/shared/hooks/useOnReturn";
import { useUndoChange } from "@/shared/hooks/useUndo";
import { t, tn } from "@/shared/i18n";
import { useToast } from "@/shared/ui/Toast";
import { itemAt } from "@/shared/item-at";

import { buildParties, freeSeats, partyNames, tableTitle, type Party } from "../model/seating";

const NOT_YET: { tables: SeatingTable[] | null; guests: ShownGuest[] } = { tables: null, guests: [] };

async function loadSeating() {
  const [tables, guests] = await Promise.all([listAll("tables"), listAll("guests")]);
  return { tables: tables.sort(compareTables), guests };
}

/** Why a party can't sit at a table, or null when it can. */
function noRoomText(party: Party, table: SeatingTable | undefined, guests: ShownGuest[]): string | null {
  const free = table ? freeSeats(guests, table) : 0;
  if (free >= party.seats) return null;
  return t("{table} has {free}; this needs {n}.", {
    table: table ? tableTitle(table) : t("That table"),
    free: tn(Math.max(0, free), "{n} free seat", "{n} free seats"),
    n: party.seats,
  });
}

/** Seats a guest and who comes with them; `onFull` when someone else gave the chairs away since the page was opened. */
async function sit(holderId: number, tableId: number | null, onFull: () => void): Promise<void> {
  try {
    await api(`/api/v1/guests/${holderId}`, { method: "PATCH", body: { table_id: tableId } });
  } catch (failure) {
    if (failedWith(failure, "tableFull")) onFull();
    throw failure;
  }
}

/** The tables, who sits where, and moving guests between them. */
export function useSeating() {
  const showToast = useToast();
  const { data, setData, error, reload, loads } = useLoaded(loadSeating, t("Could not load the seating plan."));
  useOnReturn(reload);
  const { tables, guests } = data ?? NOT_YET;
  const parties = useMemo(() => buildParties(guests), [guests]);
  const [selected, setSelected] = useState<Party | null>(null);
  const { busy, run } = useToastAction();
  const sayUndo = useUndoChange(reload);
  const setTables = useCallback(
    (change: (tables: SeatingTable[]) => SeatingTable[]) =>
      setData((current) => current && { ...current, tables: change(current.tables) }),
    [setData],
  );

  async function move(holderId: number, tableId: number | null) {
    const party = parties.find((item) => item.holder.id === holderId);
    if (!party || party.locked || party.tableId === tableId) return;
    const table = tables?.find((item) => item.id === tableId);
    const noRoom = tableId === null ? null : noRoomText(party, table, guests);
    if (noRoom) return showToast(noRoom, true);
    await run(async () => {
      await sit(holderId, tableId, reload);
      const message = table
        ? `${partyNames(party)} → ${tableTitle(table)}`
        : t("{name} is no longer seated.", { name: itemAt(party.members, 0).name });
      sayUndo(message, await findChangeEntry("update", holderId));
      setSelected(null);
      reload();
    }, t("Could not move the guest."));
  }

  /** Deleted at once; the message offers Undo instead of asking first. */
  async function deleteTable(table: SeatingTable) {
    const seated = parties.filter(({ tableId }) => tableId === table.id).reduce((sum, { seats }) => sum + seats, 0);
    const deleted = resource("tables").phrases.deleted;
    const message = seated
      ? `${deleted} ${tn(seated, "{n} guest from it has no table now.", "{n} guests from it have no table now.")}`
      : deleted;
    await run(async () => {
      await api(`/api/v1/tables/${table.id}`, { method: "DELETE" });
      if (selected?.tableId === table.id) setSelected(null);
      reload();
      sayUndo(message, await findDeleteEntry(table.id));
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
    busy,
    selected,
    toggleParty: (party: Party) => setSelected((current) => (current?.key === party.key ? null : party)),
    clearSelected: () => setSelected(null),
    move: (holderId: number, tableId: number | null) => void move(holderId, tableId),
    deleteTable: (table: SeatingTable) => void deleteTable(table),
  };
}

export type SeatingData = ReturnType<typeof useSeating>;
/** The same once the tables have loaded. */
export type LoadedSeating = SeatingData & { tables: SeatingTable[] };
