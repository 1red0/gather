"use client";

import { useState } from "react";

import type { Account } from "@/shared/domain/accounts";
import { useSaving } from "@/shared/hooks/useSaving";
import { t } from "@/shared/i18n";
import { DialogActions } from "@/shared/ui/DialogActions";
import { DialogField } from "@/shared/ui/DialogField";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { SmallDialog } from "@/shared/ui/SmallDialog";

/** Fills in or corrects an account's email; empty removes it. */
export function EmailDialog({
  account: { username, email: before },
  onSave,
  onClose,
}: {
  account: Account;
  onSave: (email: string | null) => Promise<void>;
  onClose: () => void;
}) {
  const [email, setEmail] = useState(before ?? "");
  const typed = email.trim();
  const { error, saving, submit } = useSaving(async () => {
    if (!typed && before === null) throw new Error(t("Fill in an email."));
    await onSave(typed || null);
  });

  return (
    <SmallDialog
      title={t("Email of {name}", { name: username })}
      isDirty={() => saving || typed !== (before ?? "")}
      onClose={onClose}
    >
      {(close) => (
        <form className="member-form" noValidate onSubmit={submit}>
          <DialogField
            label={t("Email")}
            hint={
              <>
                {t("Nobody else can make an account with it. Nothing is sent to it, and it doesn't sign anyone in.")}
                {before !== null && ` ${t("Leave it empty to remove it.")}`}
              </>
            }
            name="email"
            type="email"
            value={email}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            invalid={error !== null}
            onChange={setEmail}
          />
          <ErrorMessage error={error} />
          <DialogActions action={t("Save")} saving={saving} onCancel={close} />
        </form>
      )}
    </SmallDialog>
  );
}
