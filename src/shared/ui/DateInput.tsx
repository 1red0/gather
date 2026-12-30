"use client";

import type { ComponentProps, KeyboardEvent } from "react";

import { FIRST_DAY, inThisCentury, LAST_DAY } from "@/shared/domain/dates";

type DateInputProps = Omit<ComponentProps<"input">, "type" | "value" | "onChange" | "onBlur" | "onKeyDown"> & {
  value: string;
  onChange: (day: string) => void;
};

/**
 * A field for a day. A year typed with two digits, as on paper, is one of this
 * century; it is only read when the field is left or sent, as "2027" is "0020"
 * while it is being typed.
 */
export function DateInput({ value, onChange, min = FIRST_DAY, max = LAST_DAY, ...props }: DateInputProps) {
  const complete = () => {
    const day = inThisCentury(value);
    if (day !== value) onChange(day);
  };
  return (
    <input
      {...props}
      type="date"
      min={min}
      max={max}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onBlur={complete}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key === "Enter") complete();
      }}
    />
  );
}
