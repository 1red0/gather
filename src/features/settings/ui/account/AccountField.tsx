"use client";

import type { InputHTMLAttributes, SubmitEvent } from "react";

import { useMarkedForm } from "@/shared/hooks/useMarkedForm";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { MarkedField } from "@/shared/ui/MarkedField";
import { SaveButton } from "@/shared/ui/SaveButton";
import { SettingsRow } from "@/shared/ui/SettingsRow";

/** One thing about the account that its person changes by itself. `onSave` answers with what was stored. */
export function AccountField({
  id,
  title,
  label,
  hint,
  value,
  saveLabel,
  onSave,
  ...input
}: {
  id: string;
  title: string;
  label: string;
  hint: string;
  value: string;
  saveLabel: string;
  onSave: (typed: string) => Promise<string>;
} & Pick<InputHTMLAttributes<HTMLInputElement>, "type" | "autoComplete" | "maxLength" | "readOnly">) {
  const { form, busy, error, run, mark, refuse, clear, stateOf } = useMarkedForm();

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const field = event.currentTarget.elements.namedItem(id);
    if (!(field instanceof HTMLInputElement)) return;
    const typed = field.value.trim();
    if (!typed) return refuse(t("Fill in the fields marked in red."), id);
    clear();
    const stored = await run(async () => {
      // As it was stored: in lower case.
      field.value = await onSave(typed);
    });
    if (!stored) mark(id);
  }

  return (
    <SettingsRow id={id} title={title} hint={hint}>
      <form className="settings-form" method="post" noValidate ref={form} onSubmit={save}>
        {/* Starts over when something else changes the value, such as linking Google. */}
        <MarkedField
          key={value}
          {...stateOf(id)}
          label={label}
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={value}
          aria-describedby={`${id}-hint`}
          {...input}
        />
        {!input.readOnly && <SaveButton saving={busy} label={saveLabel} />}
        <ErrorMessage error={error} />
      </form>
    </SettingsRow>
  );
}
