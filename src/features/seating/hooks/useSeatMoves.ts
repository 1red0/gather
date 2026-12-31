"use client";

import { api } from "@/shared/client/api";
import { failedWith } from "@/shared/client/error-text";
import { findChangeEntry } from "@/shared/client/undo";
import { DEFAULT_TABLE_CAPACITY, MAX_TABLE_SEATS } from "@/shared/domain/enums";
import type { useToastAction } from "@/shared/hooks/useAction";
import { t } from "@/shared/i18n";
import { itemAt } from "@/shared/item-at";
import { useToast } from "@/shared/ui/Toast";

import { comingTo, isPicked, namesOf } from "../model/picked-parties";
import { canTrade, noRoomText, noSwapText, type Seats } from "../model/seat-moves";
import { partyNames, seatsNeeded, tableTitleById, type Party } from "../model/seating";
import { usePickedParties } from "./usePickedParties";
import type { UndoSteps } from "./useUndoSteps";

interface SeatingNow extends Seats {
  parties: Party[];
  run: ReturnType<typeof useToastAction>["run"];
  sayUndo: UndoSteps["say"];
  reload: () => void;
}

/** Sends a change of seats; `onFull` when someone else gave the chairs away since the page was opened. */
async function sendSeats<T>(work: () => Promise<T>, onFull: () => void): Promise<T> {
  try {
    return await work();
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

/** Moves one party to a table, or from theirs; answers with the change in the history. */
async function moveOne({ holder }: Party, table_id: number | null): Promise<number | null> {
  await api(`/api/v1/guests/${holder.id}`, { method: "PATCH", body: { table_id } });
  return findChangeEntry("update", holder.id);
}

/** Several parties at once, as one change. */
async function moveSeveral(parties: Party[], table_id: number | null): Promise<number | null> {
  const guest_ids = parties.flatMap(({ members }) => members.map(({ id }) => id));
  const { change_id } = await api<{ change_id: number | null }>("/api/v1/guests/picked", {
    method: "PATCH",
    body: { guest_ids, change: { table_id } },
  });
  return change_id;
}

function movedText(parties: Party[], tableId: number | null, tables: Seats["tables"]): string {
  if (tableId !== null) return `${namesOf(parties)} → ${tableTitleById(tables, tableId)}`;
  if (parties.length === 1)
    return t("{name} is no longer seated.", { name: itemAt(itemAt(parties, 0).members, 0).name });
  return t("{guests}: no longer seated.", { guests: namesOf(parties) });
}

/** Moving guests between the tables; `onMoved` once that is done. */
function useMoves({ parties, run, sayUndo, reload, ...seats }: SeatingNow, onMoved: () => void) {
  const showToast = useToast();

  const change = (message: string, work: () => Promise<number | null>) =>
    run(async () => {
      sayUndo(message, await sendSeats(work, reload));
      onMoved();
      reload();
    }, t("Could not move the guest."));

  function swap(one: Party, other: Party) {
    const noRoom = noSwapText(one, other, seats);
    if (noRoom) return showToast(noRoom, true);
    const message = t("{a} and {b} swapped seats.", { a: partyNames(one), b: partyNames(other) });
    const body = { other_guest_id: other.holder.id };
    void change(message, async () => {
      await api(`/api/v1/guests/${one.holder.id}/swap-seats`, { method: "POST", body });
      return findChangeEntry("update", one.holder.id);
    });
  }

  /** Says that a table is full; one party dropped on somebody there can change places with them. */
  function sayFull(going: Party[], noRoom: string, ontoKey: number | undefined) {
    const party = itemAt(going, 0);
    const onto = parties.find(({ key }) => key === ontoKey);
    if (going.length > 1 || !onto || !canTrade(party, onto) || noSwapText(party, onto, seats))
      return showToast(noRoom, true);
    const table = tableTitleById(seats.tables, onto.tableId);
    const question = t("No room at {table}. Swap {a} with {b}?", { table, a: partyNames(party), b: partyNames(onto) });
    showToast(question, false, { label: t("Swap seats"), onClick: () => swap(party, onto) });
  }

  function moveAll(those: Party[], tableId: number | null, ontoKey?: number) {
    const going = comingTo(those, tableId).filter(({ locked }) => !locked);
    if (!going.length) return;
    const noRoom = tableId === null ? null : noRoomText(seatsNeeded(going), tableId, seats);
    if (noRoom) return sayFull(going, noRoom, ontoKey);
    void change(movedText(going, tableId, seats.tables), () =>
      going.length === 1 ? moveOne(itemAt(going, 0), tableId) : moveSeveral(going, tableId),
    );
  }

  return { swap, moveAll };
}

/** Picking guests, and moving them between the tables. */
export function useSeatMoves(seating: SeatingNow) {
  const { parties, run, reload } = seating;
  const showToast = useToast();
  const { picked, pick, togglePicking, clear } = usePickedParties(parties);
  const { swap, moveAll } = useMoves(seating, clear);

  return {
    picked,
    /** Picks a guest to seat, or lets go of them; `isAdding`: beside who is picked. While two swap, the second one ends it. */
    pickParty: (party: Party, isAdding = false) => {
      const [one] = picked?.picking === "swap" ? picked.parties : [];
      if (one && canTrade(one, party)) swap(one, party);
      else pick(party, isAdding);
    },
    togglePicking,
    clearPicked: clear,
    movePicked: (tableId: number | null) => moveAll(picked?.parties ?? [], tableId),
    /** Moves the party this guest holds. When they are among those picked, all of them go. */
    move: (holderId: number, tableId: number | null, ontoKey?: number) => {
      const party = parties.find(({ holder }) => holder.id === holderId);
      if (party) moveAll(picked && isPicked(picked, party) ? picked.parties : [party], tableId, ontoKey);
    },
    /** Brings the couple's table back after it was deleted. */
    addPartyTable: () =>
      void run(async () => {
        await postPartyTable(parties);
        showToast(t("The wedding party table is back, with everyone who sits there."));
        reload();
      }),
  };
}
