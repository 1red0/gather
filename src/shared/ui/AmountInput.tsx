"use client";

import { useLayoutEffect, useRef, type ComponentProps } from "react";

import { amountProblem, formatAmount, readAmount } from "@/shared/client/money";
import type { Currency } from "@/shared/domain/currency";

type AmountInputProps = Omit<ComponentProps<"input">, "type" | "inputMode" | "value" | "onChange" | "ref"> & {
  value: string;
  onChange: (typed: string) => void;
  /** Refuses 0 too. */
  aboveZero?: boolean;
};

/**
 * A field for money. It is a text field: in a number field the browser's own
 * language decides what a dot means, and "5.000" becomes five. The form can't
 * be sent while it holds something that isn't an amount.
 */
export function AmountInput({ value, onChange, aboveZero = false, ...props }: AmountInputProps) {
  const ref = useRef<HTMLInputElement>(null);
  const problem = amountProblem(value, aboveZero);
  useLayoutEffect(() => ref.current?.setCustomValidity(problem ?? ""), [problem]);
  return (
    <input
      autoComplete="off"
      {...props}
      ref={ref}
      type="text"
      inputMode="decimal"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

/** Under a money field: how the amount typed was read, once it could be read in two ways, or what is wrong with it. */
export function AmountRead({
  typed,
  currency,
  aboveZero = false,
}: {
  typed: string;
  currency: Currency;
  aboveZero?: boolean;
}) {
  const amount = readAmount(typed);
  if (amount === null) return null;
  const problem = amountProblem(typed, aboveZero);
  if (problem) return <small className="amount-read is-wrong">{problem}</small>;
  if (amount < 1000 && !/[.,]/.test(typed)) return null;
  return <small className="amount-read">= {formatAmount(amount, currency)}</small>;
}
