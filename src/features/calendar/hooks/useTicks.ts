"use client";

import { useState } from "react";

import { resource } from "@/features/records/model/resources";
import { api } from "@/shared/client/api";
import type { PlannerData } from "@/shared/domain/records";
import { useToastAction } from "@/shared/hooks/useAction";
import { t } from "@/shared/i18n";

import type { CalendarItem } from "../model/calendar";

/** Ticks to-dos. Each tick shows at once; `ticking` has it until the reloaded list does. */
export function useTicks(tasks: PlannerData["tasks"], reload: () => void) {
  const { run } = useToastAction();
  const [ticking, setTicking] = useState<ReadonlyMap<number, boolean>>(new Map());

  const forget = (ids: number[]) => setTicking((current) => new Map([...current].filter(([id]) => !ids.includes(id))));

  async function tick({ record, done }: CalendarItem) {
    if (!record) return;
    const { id } = record;
    setTicking((current) => new Map(current).set(id, !done));
    const ticked = await run(
      () => api(`${resource("tasks").endpoint}/${id}`, { method: "PATCH", body: { done: !done } }),
      t("Could not update the task."),
    );
    if (ticked) reload();
    else forget([id]);
  }

  // Reloaded data that already has the tick.
  const settled = [...ticking].filter(([id, done]) => tasks.find((task) => task.id === id)?.done === done);
  if (settled.length) forget(settled.map(([id]) => id));

  return { ticking, tick };
}
