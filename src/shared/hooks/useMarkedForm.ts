"use client";

import { useRef, useState } from "react";

import { useAction } from "./useAction";
import { itemAt } from "@/shared/item-at";

/**
 * A form that marks the fields that are wrong in red, moves to the first one
 * and says why (`ErrorMessage`). A field is no longer marked once it is changed.
 */
export function useMarkedForm<Field extends string>() {
  const form = useRef<HTMLFormElement>(null);
  const [invalid, setInvalid] = useState<readonly Field[]>([]);
  const { busy, error, setError, run } = useAction();

  function mark(...fields: Field[]) {
    setInvalid(fields);
    const first = form.current?.elements.namedItem(itemAt(fields, 0));
    if (first instanceof HTMLElement) first.focus();
  }

  return {
    form,
    busy,
    error,
    run,
    mark,
    /** Doesn't send the form: marks the fields and says why. */
    refuse: (message: string, ...fields: Field[]) => {
      setError(message);
      mark(...fields);
    },
    clear: () => setInvalid([]),
    /** What each field's `MarkedField` needs to know. */
    stateOf: (name: Field) => ({
      name,
      invalid: invalid.includes(name),
      onFix: () => setInvalid((current) => current.filter((other) => other !== name)),
    }),
  };
}
