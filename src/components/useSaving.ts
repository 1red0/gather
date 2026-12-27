"use client";

import { useState, type FormEvent } from "react";

import { tServer } from "@/lib/i18n";

/** A form in a small dialog that says what went wrong and stays open. */
export function useSaving(save: () => Promise<void>) {
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await save();
    } catch (failure) {
      setError(tServer((failure as Error).message));
      setSaving(false);
    }
  }
  return { error, saving, submit };
}
