import type { InputHTMLAttributes, ReactNode } from "react";

import { refusalText } from "@/shared/client/error-text";
import { WEB_LINK_PATTERN } from "@/shared/client/web-link";
import type { Currency } from "@/shared/domain/currency";
import { t } from "@/shared/i18n";
import { AmountInput, AmountRead } from "@/shared/ui/AmountInput";
import { DateInput } from "@/shared/ui/DateInput";
import { MenuChoice, MenuIcon } from "@/shared/ui/MenuIcon";
import { lockProps, useViewOnly } from "@/shared/ui/ViewOnly";

import type { Choice, FieldConfig } from "../../model/resource-config";

export interface ControlProps {
  field: FieldConfig;
  value: string | boolean;
  onChange: (value: string | boolean) => void;
  choices?: readonly Choice[] | undefined;
  disabled?: boolean;
  /** The empty option, when it can be picked (e.g. "No table assigned"). */
  emptyLabel?: string | undefined;
  /** What an amount is in. */
  currency?: Currency;
}

const className = (field: FieldConfig, more = "") => `form-field${more}${field.wide ? " is-wide" : ""}`;

/** The label above, the hint under; the field itself in between. */
function FormField({ field, children }: { field: FieldConfig; children: ReactNode }) {
  return (
    <label className={className(field)}>
      <span className={field.menuIcon ? "menu-with-icon" : undefined}>
        {field.menuIcon && <MenuIcon kind={field.menuIcon} />}
        {field.label}
        {field.required ? " *" : ""}
      </span>
      {children}
      {field.hint && <small className="field-hint">{field.hint}</small>}
    </label>
  );
}

/** Choices can't be read-only, so they are disabled for view-only accounts. */
const useLocked = (disabled = false) => useViewOnly() || disabled;

function Checkbox({ field, value, onChange, disabled }: ControlProps) {
  return (
    <label className={className(field, " checkbox-field")}>
      <input
        type="checkbox"
        name={field.name}
        checked={Boolean(value)}
        disabled={useLocked(disabled)}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{field.label}</span>
    </label>
  );
}

const isGuestMenu = (value: unknown): value is "standard" | "vegetarian" =>
  value === "standard" || value === "vegetarian";

/** Menus: a button per menu with its icon, like on the RSVP link. */
function MenuField({ field, value, onChange, choices = field.choices, disabled }: ControlProps) {
  return (
    <div className={className(field)}>
      <span>
        {field.label}
        {field.required ? " *" : ""}
      </span>
      <MenuChoice
        name={field.name}
        label={field.label}
        value={isGuestMenu(value) ? value : ""}
        options={(choices ?? []).flatMap(([menu, label]) => (isGuestMenu(menu) ? [[menu, label] as const] : []))}
        onChange={onChange}
        required={field.required}
        disabled={useLocked(disabled)}
      />
      {field.hint && <small className="field-hint">{field.hint}</small>}
    </div>
  );
}

function Select({ field, value, onChange, choices = field.choices, disabled, emptyLabel }: ControlProps) {
  return (
    <FormField field={field}>
      <select
        name={field.name}
        required={field.required}
        disabled={useLocked(disabled)}
        value={String(value)}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="" disabled={field.required && !emptyLabel}>
          {emptyLabel ?? t("Choose {label}", { label: field.label.toLowerCase() })}
        </option>
        {choices?.map(([option, label]) => (
          <option key={option} value={option}>
            {label}
          </option>
        ))}
      </select>
    </FormField>
  );
}

function TextArea({ field, value, onChange, disabled }: ControlProps) {
  return (
    <FormField field={field}>
      <textarea
        name={field.name}
        rows={3}
        required={field.required}
        {...lockProps(useViewOnly(), disabled)}
        value={String(value)}
        onChange={(event) => onChange(event.target.value)}
      />
    </FormField>
  );
}

const numberProps = ({ integer, min, max }: FieldConfig) => ({
  step: integer ? "1" : undefined,
  min: min ?? 0,
  max,
  inputMode: integer ? ("numeric" as const) : ("decimal" as const),
});

/** The rules of a kind of text, and what to do about one that breaks them. */
const TEXT_RULES: Partial<Record<NonNullable<FieldConfig["kind"]>, () => InputHTMLAttributes<HTMLInputElement>>> = {
  tel: () => ({
    pattern: String.raw`\s*\+?([\(\).\s\-]*[0-9]){7,15}[\(\).\s\-]*`,
    ...{ "data-problem": refusalText({ code: "phoneDigits" }) },
  }),
  // Not a "url", which refuses www.example.com: https:// is added when it is saved (webLinkIn).
  url: () => ({
    type: "text",
    inputMode: "url",
    autoCapitalize: "none",
    spellCheck: false,
    pattern: WEB_LINK_PATTERN,
    ...{ "data-problem": t("Write a web address, such as www.example.com.") },
  }),
};
function Amount({ field, value, onChange, disabled, currency = "RON" }: ControlProps) {
  const viewOnly = useViewOnly();
  return (
    <FormField field={field}>
      <AmountInput
        name={field.name}
        required={field.required}
        {...lockProps(viewOnly, disabled)}
        value={String(value)}
        onChange={onChange}
      />
      {!viewOnly && !disabled && <AmountRead typed={String(value)} currency={currency} />}
    </FormField>
  );
}

function DateField({ field, value, onChange, disabled }: ControlProps) {
  const viewOnly = useViewOnly();
  return (
    <FormField field={field}>
      <DateInput
        name={field.name}
        required={field.required}
        // Date pickers can still open on a read-only field (iOS), so lock them fully.
        {...lockProps(viewOnly, disabled === true || viewOnly)}
        value={String(value)}
        onChange={onChange}
      />
    </FormField>
  );
}

function TextInput({ field, value, onChange, disabled }: ControlProps) {
  const viewOnly = useViewOnly();
  return (
    <FormField field={field}>
      <input
        type={field.kind ?? "text"}
        name={field.name}
        required={field.required}
        maxLength={field.maxLength}
        {...lockProps(viewOnly, disabled)}
        {...(field.kind === "number" && numberProps(field))}
        {...(field.kind && TEXT_RULES[field.kind]?.())}
        value={String(value)}
        onChange={(event) => onChange(event.target.value)}
      />
    </FormField>
  );
}

/** A field of a form, drawn by its kind. */
export function Control(props: ControlProps) {
  const { kind, name } = props.field;
  if (kind === "checkbox") return <Checkbox {...props} />;
  if (kind === "select") return name.endsWith("menu_type") ? <MenuField {...props} /> : <Select {...props} />;
  if (kind === "date") return <DateField {...props} />;
  if (kind === "amount") return <Amount {...props} />;
  return kind === "textarea" ? <TextArea {...props} /> : <TextInput {...props} />;
}
