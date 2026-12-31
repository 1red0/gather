"use client";

import { useMemo, useState } from "react";

import { api, listAll } from "@/shared/client/api";
import { failedWith } from "@/shared/client/error-text";
import type { Guest } from "@/shared/domain/records";
import { MOST_IMPORTED, type ImportedGuest } from "@/shared/domain/schemas/guest-import";
import { useAction } from "@/shared/hooks/useAction";
import { t, tn } from "@/shared/i18n";

import { rowsOf } from "../model/import/cells";
import { columnsOf, type Columns } from "../model/import/columns";
import { peopleIn, previewOf } from "../model/import/preview";
import { readGuests, type Defaults } from "../model/import/read-list";
import { everyoneComes } from "../model/pairs";
import type { ColumnKind } from "../model/import/words";

/** Says how it went; the entry of the history that takes it back, or null when it isn't known. */
export type OnImported = (message: string, changeId: number | null) => void;

const NO_COLUMNS: Columns = { kinds: [], rows: [] };

/** Adds them; says how it went, with the entry of the history that takes it back when it is known. */
async function send(guests: ImportedGuest[], saveId: string): Promise<Parameters<OnImported>> {
  try {
    const { added, change_id } = await api<{ added: number; change_id: number | null }>("/api/v1/guests/import", {
      method: "POST",
      body: { guests },
      saveId,
    });
    return [tn(added, "{n} guest added.", "{n} guests added."), change_id];
  } catch (failure) {
    // The answer to an earlier try got lost on the way.
    if (!failedWith(failure, "savedBefore")) throw failure;
    return [t("The list was added the first time."), null];
  }
}

const tooMany = () =>
  t("At most {most} lines can be added at once. Untick some, and add them after.", { most: MOST_IMPORTED });

/** A pasted list of guests: read, looked over, then added at once. */
export function useGuestImport(guests: Guest[], onImported: OnImported) {
  const action = useAction();
  const [saveId] = useState(() => crypto.randomUUID());
  const [text, setText] = useState("");
  const [defaults, setDefaults] = useState<Defaults>({
    guest_type: "friend",
    guest_side: "both",
    menu_type: "standard",
    attends_church: everyoneComes(guests, "attends_church"),
    attends_city_hall: everyoneComes(guests, "attends_city_hall"),
  });
  const [columns, setColumns] = useState(NO_COLUMNS);
  /** The guests on the list already; null until the pasted ones are looked over. */
  const [onList, setOnList] = useState<Guest[] | null>(null);
  /** The rows ticked or unticked by hand, by their line. */
  const [picked, setPicked] = useState<ReadonlyMap<number, boolean>>(new Map());

  const rows = useMemo(
    () => previewOf(readGuests(columns.rows, columns.kinds, defaults), onList ?? [], picked),
    [columns, defaults, onList, picked],
  );
  const ticked = rows.filter((row) => row.ticked);

  const lookOver = () =>
    action.run(async () => {
      const read = columnsOf(rowsOf(text));
      if (read.rows.length === 0) return action.setError(t("Paste some names first."));
      // Read again: the other half of the couple may be filling in the same list.
      setOnList(await listAll("guests"));
      setColumns(read);
      setPicked(new Map());
    });

  return {
    text,
    setText,
    defaults,
    setDefaults,
    busy: action.busy,
    error: action.error,
    isRead: onList !== null,
    kinds: columns.kinds,
    /** The first cell with something in it, to tell the columns apart by. */
    sampleOf: (at: number) => columns.rows.map((row) => row[at]).find(Boolean) ?? "",
    setKind: (at: number, kind: ColumnKind) =>
      setColumns({ ...columns, kinds: columns.kinds.map((old, place) => (place === at ? kind : old)) }),
    rows,
    people: peopleIn(ticked),
    tick: (line: number, isTicked: boolean) => setPicked(new Map(picked).set(line, isTicked)),
    lookOver,
    backToText: () => {
      action.setError(null);
      setOnList(null);
    },
    add: () =>
      action.run(async () => {
        if (ticked.length > MOST_IMPORTED) return action.setError(tooMany());
        onImported(
          ...(await send(
            ticked.map(({ guest }) => guest),
            saveId,
          )),
        );
      }, t("Could not save these details.")),
  };
}

export type GuestImport = ReturnType<typeof useGuestImport>;
