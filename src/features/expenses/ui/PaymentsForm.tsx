"use client";

import { useEffect } from "react";

import { CalendarEditor, type Editing } from "@/features/calendar/ui/CalendarEditor";
import type { PlannerData } from "@/shared/domain/records";
import { useToday } from "@/shared/hooks/useToday";

/** A vendor's form, open at its payments. */
export function PaymentsForm({
  editing,
  data,
  onClose,
  onSaved,
}: {
  editing: Editing;
  data: PlannerData;
  onClose: () => void;
  onSaved: () => void;
}) {
  const today = useToday();
  useEffect(() => {
    const label = document.getElementById("payments-label");
    // Safari scrolls back to whatever has the focus, so "Add payment" gets it.
    label
      ?.closest("[role=group]")
      ?.querySelector<HTMLElement>(".payment-actions button")
      ?.focus({ preventScroll: true });
    label?.scrollIntoView({ block: "center" });
  }, []);
  return <CalendarEditor editing={editing} data={data} day={today} onClose={onClose} onSaved={onSaved} />;
}
