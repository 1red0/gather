"use client";

import type { SubmitEvent } from "react";

import { useAction } from "./useAction";

/** A form in a small dialog that says what went wrong and stays open. */
export function useSaving(save: () => Promise<void>) {
  const { busy: saving, error, run } = useAction();
  function submit(event: SubmitEvent) {
    event.preventDefault();
    return run(save);
  }
  return { error, saving, submit };
}
