import type { InputHTMLAttributes, ReactNode } from "react";

import { DateInput } from "./DateInput";

/** A field of a dialog's form, whose value the dialog keeps. Red while `invalid`. */
export function DialogField({
  label,
  hint,
  invalid = false,
  value,
  onChange,
  ...input
}: {
  label: string;
  hint?: ReactNode;
  invalid?: boolean;
  value?: string;
  onChange: (value: string) => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value">) {
  const props = { ...input, value, "aria-invalid": invalid || undefined };
  return (
    <label className={`form-field${invalid ? " is-invalid" : ""}`}>
      <span>{label}</span>
      {input.type === "date" ? (
        <DateInput {...props} value={value ?? ""} onChange={onChange} />
      ) : (
        <input {...props} onChange={(event) => onChange(event.target.value)} />
      )}
      {hint && <small className="field-hint">{hint}</small>}
    </label>
  );
}
