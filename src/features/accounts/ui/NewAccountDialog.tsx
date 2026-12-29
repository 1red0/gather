"use client";

import { useState } from "react";

import { useSaving } from "@/shared/hooks/useSaving";
import { t } from "@/shared/i18n";
import { DialogActions } from "@/shared/ui/DialogActions";
import { DialogField } from "@/shared/ui/DialogField";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { SmallDialog } from "@/shared/ui/SmallDialog";

/** Names a new account. */
export function NewAccountDialog({
  onMake,
  onClose,
}: {
  onMake: (username: string) => Promise<void>;
  onClose: () => void;
}) {
  const [username, setUsername] = useState("");
  const { error, saving, submit } = useSaving(async () => {
    if (!username.trim()) throw new Error(t("Fill in a username."));
    await onMake(username);
  });

  return (
    <SmallDialog title={t("New account")} isDirty={() => saving || username.trim() !== ""} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={submit}>
          <DialogField
            label={t("Username")}
            hint={t("Lowercase letters, digits, dot, dash or underscore. They sign in with it.")}
            name="username"
            value={username}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            invalid={error !== null}
            onChange={setUsername}
          />
          <small className="field-hint">
            {t(
              "It starts in no wedding: they make their own, or you give them access to one. They get a temporary password that you send them.",
            )}
          </small>
          <ErrorMessage error={error} />
          <DialogActions action={t("Create")} saving={saving} onCancel={close} />
        </form>
      )}
    </SmallDialog>
  );
}
