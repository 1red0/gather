"use client";

import { type SubmitEvent, useState } from "react";

import { api } from "@/shared/client/api";
import { useAction } from "@/shared/hooks/useAction";
import { useUnsavedWarning } from "@/shared/hooks/useUnsavedWarning";
import { t } from "@/shared/i18n";
import { useToast } from "@/shared/ui/Toast";

import {
  type EventForm,
  type PlannerEvent,
  sameForm,
  type Slot,
  type SlotForm,
  toForm,
  toPayload,
} from "../model/event-form";

/** The dates, times and venues as typed, and saving them. */
export function useEventForm(loaded: PlannerEvent) {
  const showToast = useToast();
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(() => toForm(loaded));
  const [form, setForm] = useState<EventForm>(saved);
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

  async function save(event: SubmitEvent) {
    event.preventDefault();
    await run(async () => {
      const stored = toForm(await api<PlannerEvent>("/api/v1/event", { method: "PUT", body: toPayload(form) }));
      setSaved(stored);
      setForm(stored);
      showToast(t("Event details saved."));
    }, t("Could not save these details."));
  }

  return { form, change, changed, busy, error, save };
}
