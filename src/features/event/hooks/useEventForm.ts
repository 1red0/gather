"use client";

import { type SubmitEvent, useCallback, useState } from "react";

import { api } from "@/shared/client/api";
import { formatDate } from "@/shared/client/format";
import type { PlannerData } from "@/shared/domain/records";
import { useAction } from "@/shared/hooks/useAction";
import { useUndoChange } from "@/shared/hooks/useUndo";
import { useUnsavedWarning } from "@/shared/hooks/useUnsavedWarning";
import { t } from "@/shared/i18n";
import { useToast } from "@/shared/ui/Toast";

import { type EventData, loadEvent } from "../model/event-data";
import {
  type EventForm,
  type PlannerEvent,
  sameForm,
  type Slot,
  type SlotForm,
  toForm,
  toPayload,
} from "../model/event-form";
import { isMoved, type MoveChoice, type MoveOffer, moveOffer, withCeremoniesMoved } from "../model/moving-event";

/** The dates, times and venues as typed, and saving them; `onReloaded` gets what else a new date changed. */
export function useEventForm(loaded: PlannerEvent, onReloaded: (fresh: EventData) => void) {
  const showToast = useToast();
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(() => toForm(loaded));
  const [form, setForm] = useState<EventForm>(saved);
  const [offer, setOffer] = useState<MoveOffer | null>(null);
  const changed = !sameForm(saved, form);
  useUnsavedWarning(changed);
  // Loaded again: what someone else saved shows, unless there is something of their own here.
  const [shown, setShown] = useState(loaded);
  if (shown !== loaded) {
    setShown(loaded);
    if (!changed) {
      setSaved(toForm(loaded));
      setForm(toForm(loaded));
    }
  }

  const change = (slot: Slot, values: Partial<SlotForm>) =>
    setForm((current) => ({ ...current, [slot]: { ...current[slot], ...values } }));

  const show = useCallback((event: PlannerEvent) => {
    setSaved(toForm(event));
    setForm(toForm(event));
  }, []);

  const reload = useCallback(async () => {
    const fresh = await loadEvent();
    show(fresh.event);
    onReloaded(fresh);
  }, [show, onReloaded]);
  const sayUndo = useUndoChange(reload);

  async function save(event: SubmitEvent) {
    event.preventDefault();
    await run(async () => {
      if (isMoved(saved, form)) {
        const found = moveOffer(saved, form, await api<PlannerData>("/api/v1/overview"));
        if (found) return setOffer(found);
      }
      show(await api<PlannerEvent>("/api/v1/event", { method: "PUT", body: toPayload(form) }));
      showToast(t("Event details saved."));
    }, t("Could not save these details."));
  }

  /** Saves the new date with what was ticked. */
  async function move({ to }: MoveOffer, moved: EventForm, { dueDates, askAgain }: MoveChoice) {
    const { event, change_id } = await api<{ event: PlannerEvent; change_id: number | null }>("/api/v1/event/move", {
      method: "POST",
      body: { ...toPayload(moved), move_due_dates: dueDates, ask_again: askAgain },
    });
    show(event);
    setOffer(null);
    sayUndo(t("The wedding was moved to {date}.", { date: formatDate(to) }), change_id);
    if (askAgain) onReloaded(await loadEvent());
  }

  const moving = offer && {
    offer,
    onMove: (choice: MoveChoice) => move(offer, withCeremoniesMoved(form, offer, choice.ceremonies), choice),
    onClose: () => setOffer(null),
  };
  return { form, change, changed, busy, error, save, moving };
}
