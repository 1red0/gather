"use client";

import type { SubmitEvent } from "react";

import { api } from "@/shared/client/api";
import { useMarkedForm } from "@/shared/hooks/useMarkedForm";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { MarkedField } from "@/shared/ui/MarkedField";
import { SaveButton } from "@/shared/ui/SaveButton";
import { SettingsRow } from "@/shared/ui/SettingsRow";

/** Whom guests can call with questions: a phone on every link, once the couple writes one. */
export function QuestionsPhone({
  phone,
  onSaved,
}: {
  phone: string | null;
  onSaved: (phone: string | null, changeId: number | null) => void;
}) {
  const { form, busy, error, run, mark, clear, stateOf } = useMarkedForm<"questions_phone">();

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = new FormData(event.currentTarget).get("questions_phone");
    const body = { phone: (typeof typed === "string" && typed.trim()) || null };
    clear();
    const stored = await run(async () => {
      const saved = await api<{ phone: string | null; change_id: number | null }>("/api/v1/invitation/contact", {
        method: "PUT",
        body,
      });
      onSaved(saved.phone, saved.change_id);
    });
    if (!stored) mark("questions_phone");
  }

  return (
    <SettingsRow
      id="questions-phone"
      title={t("A phone for questions")}
      hint={t("Everyone who opens an invitation link sees it. Leave it empty to show none.")}
    >
      <form className="settings-form" noValidate ref={form} onSubmit={save}>
        <MarkedField
          {...stateOf("questions_phone")}
          label={t("Phone (optional)")}
          type="tel"
          autoComplete="off"
          defaultValue={phone ?? ""}
        />
        <SaveButton saving={busy} label={t("Save the phone")} />
        <ErrorMessage error={error} />
      </form>
    </SettingsRow>
  );
}
