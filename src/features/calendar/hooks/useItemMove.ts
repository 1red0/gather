"use client";

import { resource } from "@/features/records/model/resources";
import { api } from "@/shared/client/api";
import { formatDate } from "@/shared/client/format";
import { findChangeEntry } from "@/shared/client/undo";
import { useToastAction } from "@/shared/hooks/useAction";
import { useUndoChange } from "@/shared/hooks/useUndo";
import { t } from "@/shared/i18n";

import { movedTo, type CalendarItem } from "../model/calendar";

/** Moves a to-do or a payment's due date to another day, with a way back. */
export function useItemMove(reload: () => void) {
  const { run } = useToastAction();
  const sayUndo = useUndoChange(reload);

  return async (item: CalendarItem, day: string) => {
    if (!item.record) return;
    const { resource: key, id } = item.record;
    await run(async () => {
      await api(`${resource(key).endpoint}/${id}`, { method: "PATCH", body: movedTo(item, day) });
      reload();
      sayUndo(t("Moved to {date}.", { date: formatDate(day) }), await findChangeEntry("update", id));
    }, t("Could not move this item."));
  };
}
