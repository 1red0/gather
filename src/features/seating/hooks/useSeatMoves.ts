"use client";

import { useState } from "react";

import { api } from "@/shared/client/api";
import { failedWith } from "@/shared/client/error-text";
import { findChangeEntry } from "@/shared/client/undo";
import { DEFAULT_TABLE_CAPACITY, MAX_TABLE_SEATS } from "@/shared/domain/enums";
import type { useToastAction } from "@/shared/hooks/useAction";
import type { useUndoChange } from "@/shared/hooks/useUndo";
import { t } from "@/shared/i18n";
import { itemAt } from "@/shared/item-at";
import { useToast } from "@/shared/ui/Toast";

import { canTrade, noRoomText, noSwapText, type Seats } from "../model/seat-moves";
import { partyNames, seatsNeeded, tableTitleById, type Party } from "../model/seating";

/** Who is picked to be seated; `isSwapping`: the next one picked changes places with them. */
export interface Picked {
  party: Party;
  isSwapping: boolean;
}

interface SeatingNow extends Seats {
  parties: Party[];
  run: ReturnType<typeof useToastAction>["run"];
  sayUndo: ReturnType<typeof useUndoChange>;
  reload: () => void;
}

/** Sends a change of seats; `onFull` when someone else gave the chairs away since the page was opened. */
async function sendSeats(work: () => Promise<unknown>, onFull: () => void): Promise<void> {
  try {
    await work();
  } catch (failure) {
    if (failedWith(failure, "tableFull")) onFull();
    throw failure;
  }
}

/** The couple's table, with room for everyone who belongs there: they sit at it at once. */
function postPartyTable(parties: Party[]): Promise<unknown> {
  const needed = seatsNeeded(parties.filter(({ locked }) => locked));
  const capacity = Math.min(MAX_TABLE_SEATS, Math.max(DEFAULT_TABLE_CAPACITY.wedding_party, needed));
  return api("/api/v1/tables", { method: "POST", body: { table_type: "wedding_party", capacity } });
}

/** Picking guests, and moving them between the tables. */
export function useSeatMoves({ parties, run, sayUndo, reload, ...seats }: SeatingNow) {
  const showToast = useToast();
  const [picked, setPicked] = useState<Picked | null>(null);

  const change = (holderId: number, message: string, work: () => Promise<unknown>) =>
    run(async () => {
      await sendSeats(work, reload);
      sayUndo(message, await findChangeEntry("update", holderId));
      setPicked(null);
      reload();
    }, t("Could not move the guest."));

  function swap(one: Party, other: Party) {
    const noRoom = noSwapText(one, other, seats);
    if (noRoom) return showToast(noRoom, true);
    const message = t("{a} and {b} swapped seats.", { a: partyNames(one), b: partyNames(other) });
    const body = { other_guest_id: other.holder.id };
    void change(one.holder.id, message, () =>
      api(`/api/v1/guests/${one.holder.id}/swap-seats`, { method: "POST", body }),
    );
  }

  /** Says that a table is full; dropped on somebody there, they can change places. */
  function sayFull(party: Party, noRoom: string, ontoKey: number | undefined) {
    const onto = parties.find(({ key }) => key === ontoKey);
    if (!onto || !canTrade(party, onto) || noSwapText(party, onto, seats)) return showToast(noRoom, true);
    const table = tableTitleById(seats.tables, onto.tableId);
    const question = t("No room at {table}. Swap {a} with {b}?", { table, a: partyNames(party), b: partyNames(onto) });
    showToast(question, false, { label: t("Swap seats"), onClick: () => swap(party, onto) });
  }

  function move(holderId: number, tableId: number | null, ontoKey?: number) {
    const party = parties.find((item) => item.holder.id === holderId);
    if (!party || party.locked || party.tableId === tableId) return;
    const noRoom = tableId === null ? null : noRoomText(party, tableId, seats);
    if (noRoom) return sayFull(party, noRoom, ontoKey);
    const message =
      tableId === null
        ? t("{name} is no longer seated.", { name: itemAt(party.members, 0).name })
        : `${partyNames(party)} → ${tableTitleById(seats.tables, tableId)}`;
    void change(holderId, message, () =>
      api(`/api/v1/guests/${holderId}`, { method: "PATCH", body: { table_id: tableId } }),
    );
  }

  return {
    selected: picked?.party ?? null,
    isSwapping: picked?.isSwapping === true,
    /** Picks a guest to seat, or lets go of them; while two swap, the second one ends it. */
    pickParty: (party: Party) => {
      if (picked?.isSwapping && canTrade(picked.party, party)) swap(picked.party, party);
      else setPicked(picked?.party.key === party.key ? null : { party, isSwapping: false });
    },
    startSwap: () => setPicked((now) => now && { ...now, isSwapping: !now.isSwapping }),
    clearSelected: () => setPicked(null),
    move,
    /** Brings the couple's table back after it was deleted. */
    addPartyTable: () =>
      void run(async () => {
        await postPartyTable(parties);
        showToast(t("The wedding party table is back, with everyone who sits there."));
        reload();
      }),
  };
}
