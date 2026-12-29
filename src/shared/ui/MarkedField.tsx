import type { InputHTMLAttributes } from "react";

/** A field of a form made with `useMarkedForm`: red while it is wrong, until it is changed. */
export function MarkedField({
  label,
  hint,
  invalid,
  onFix,
  ...input
}: {
  label: string;
  hint?: string;
  invalid: boolean;
  onFix: () => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "onChange">) {
  return (
    <label className={`form-field${invalid ? " is-invalid" : ""}`}>
      <span>{label}</span>
      <input {...input} aria-invalid={invalid || undefined} onChange={onFix} />
      {hint && <small className="field-hint">{hint}</small>}
    </label>
  );
}
