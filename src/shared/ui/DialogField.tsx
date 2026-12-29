import type { InputHTMLAttributes, ReactNode } from "react";

/** A field of a dialog's form, whose value the dialog keeps. Red while `invalid`. */
export function DialogField({
  label,
  hint,
  invalid = false,
  onChange,
  ...input
}: {
  label: string;
  hint?: ReactNode;
  invalid?: boolean;
  onChange: (value: string) => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "onChange">) {
  return (
    <label className={`form-field${invalid ? " is-invalid" : ""}`}>
      <span>{label}</span>
      <input {...input} aria-invalid={invalid || undefined} onChange={(event) => onChange(event.target.value)} />
      {hint && <small className="field-hint">{hint}</small>}
    </label>
  );
}
