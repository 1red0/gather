"use client";

import { useEffect, useMemo, useState } from "react";

import { loadAppearance } from "@/shared/appearance/wedding-appearance";
import { listAll } from "@/shared/client/api";
import { undoChange } from "@/shared/client/undo";
import { HttpError } from "@/shared/errors";
import { useToastAction } from "@/shared/hooks/useAction";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { useOnReturn } from "@/shared/hooks/useOnReturn";
import { t } from "@/shared/i18n";
import { doNothing } from "@/shared/nothing";
import { useToast } from "@/shared/ui/Toast";

import { type Entry, isUndo, type Listed, namesFor } from "../model/changes";

const PAGE = 50;

/** The lists whose records the entries mention by id. */
async function loadListed(): Promise<Listed> {
  const [tables, guests, venues] = await Promise.all([listAll("tables"), listAll("guests"), listAll("venues")]);
  return { tables, guests, venues };
}

/** The newer change a refusal says has to be taken back first, by its id. */
function changeInTheWay(failure: unknown): number | null {
  const change = failure instanceof HttpError ? failure.refusals[0]?.values?.change : undefined;
  return typeof change === "number" ? change : null;
}

/** The latest changes, and taking one back. */
export function useHistory() {
  const showToast = useToast();
  const [limit, setLimit] = useState(PAGE);
  const {
    data: entries,
    error,
    reload,
  } = useLoaded<Entry[]>(`/api/v1/history?offset=0&limit=${limit}`, t("Could not load the history."));
  const { data: listed, reload: reloadListed } = useLoaded(loadListed, t("Could not load the history."));
  useOnReturn(reload);
  useOnReturn(reloadListed);
  // The details wait for them: until then an id would read as something deleted.
  const names = useMemo(() => listed && namesFor(entries ?? [], listed), [entries, listed]);
  const { run } = useToastAction();
  /** The entry being taken back now. */
  const [busy, setBusy] = useState<number | null>(null);
  /** The entry that has to be taken back before the one that was just refused. */
  const [first, setFirst] = useState<number | null>(null);

  useEffect(() => {
    if (first !== null) document.getElementById(`change-${first}`)?.scrollIntoView({ block: "center" });
  }, [first]);

  async function undo(entry: Entry) {
    setBusy(entry.id);
    setFirst(null);
    await run(async () => {
      await undoChange(entry.id).catch((failure: unknown) => {
        setFirst(changeInTheWay(failure));
        throw failure;
      });
      showToast(isUndo(entry) ? t("Change redone.") : t("Change reverted."));
      reload();
      // Undoing a change of the wedding's colours shows at once.
      if (entry.entity === "event_details") await loadAppearance().catch(doNothing);
    }, t("Could not revert this change."));
    setBusy(null);
  }

  return {
    entries,
    error,
    reload,
    names,
    busy,
    first,
    undo,
    hasMore: entries?.length === limit,
    showMore: () => setLimit((current) => current + PAGE),
  };
}
