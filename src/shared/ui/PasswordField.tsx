"use client";

import { useId, useState, type ComponentProps } from "react";

import { t } from "@/shared/i18n";

/** A password, with a button that shows what was typed. */
export function PasswordField({
  label,
  hint,
  ...input
}: { label: string; hint?: string } & Omit<ComponentProps<"input">, "type" | "id">) {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div className="form-field password-field">
      <span>
        <label htmlFor={id}>{label}</label>
        <button className="link-button" type="button" aria-controls={id} onClick={() => setShown(!shown)}>
          {shown ? t("Hide") : t("Show")}
          <span className="visually-hidden">: {label}</span>
        </button>
      </span>
      <input id={id} type={shown ? "text" : "password"} autoCapitalize="none" spellCheck={false} {...input} />
      {hint && <small className="field-hint">{hint}</small>}
    </div>
  );
}
