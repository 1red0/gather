"use client";

import { useState } from "react";

import { listAll } from "@/shared/client/api";
import { useErrorToast, useLoaded } from "@/shared/hooks/useLoaded";
import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";

import { typedCurrency } from "../model/editor/currency-change";
import { changed, pricing, rulesOf } from "../model/editor/form-rules";
import { initialState, nextState, type FormState, type Subject } from "../model/editor/form-state";
import { guestFacts, unlinked } from "../model/editor/pairing";

const loadTables = () => listAll("tables");

/** What is typed in a record's form, and what follows from it. */
export function useRecordForm(about: Omit<Subject, "tables">) {
  const { currency, formatMoney } = usePlanner();
  const {
    data: tables,
    error,
    reload: reloadTables,
  } = useLoaded(about.config.key === "guests" ? loadTables : null, t("Could not load existing tables."));
  useErrorToast(error);
  const [isUnlinked, setUnlinked] = useState(false);
  const subject: Subject = { ...(isUnlinked ? unlinked(about) : about), tables: tables ?? [] };
  const [opened] = useState<FormState>(() => initialState(subject));
  const [form, setForm] = useState(opened);
  return {
    subject,
    form,
    /** The form as it was when it opened. */
    opened,
    /** Changes some of the form. */
    change: (some: Partial<FormState>) => setForm((current) => ({ ...current, ...some })),
    /** The guest and their plus-one were taken apart: the form goes on with what was typed in it. */
    unlink: () => {
      setUnlinked(true);
      setForm((current) => ({ ...current, partnerMode: "existing" }));
    },
    /** The same form again, for the next guest. */
    startNext: () => {
      setForm(nextState(subject, form));
      reloadTables();
    },
    /** Types in a field of the record. */
    setValue: (name: string, value: string | boolean) =>
      setForm((current) => ({
        ...current,
        typedIn: typedCurrency(subject.config.fields, current, name, value),
        values: changed(subject, current.values, name, value),
      })),
    rules: rulesOf(subject, form, { currency, format: formatMoney }),
    facts: guestFacts(subject, form),
    pricing: pricing(subject, form),
  };
}

export type RecordForm = ReturnType<typeof useRecordForm>;
