"use client";

import { type SubmitEvent, useState } from "react";

import { api } from "@/shared/client/api";
import { failedWith } from "@/shared/client/error-text";
import { type AddedMember, EXISTING_ACCOUNT_MESSAGE, type Member, receiptsOf } from "@/shared/domain/members";
import { useAction } from "@/shared/hooks/useAction";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { DialogActions } from "@/shared/ui/DialogActions";
import { DialogField } from "@/shared/ui/DialogField";
import { SmallDialog } from "@/shared/ui/SmallDialog";

import { AccessFields } from "./AccessFields";

/** A new account or, once the admin says it is the person they mean, someone who has one. */
export function AddMemberDialog({ onAdded, onClose }: { onAdded: (added: AddedMember) => void; onClose: () => void }) {
  const [username, setUsername] = useState("");
  const [access, setAccess] = useState<Pick<Member, "role" | "receipts">>({ role: "viewer", receipts: "none" });
  const { busy: saving, error, setError, run } = useAction();
  /** The username typed belongs to someone. */
  const [existing, setExisting] = useState(false);

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!username.trim()) return setError(t("Fill in a username."));
    await run(async () => {
      try {
        onAdded(
          await api<AddedMember>("/api/v1/members", {
            method: "POST",
            body: { username, role: access.role, receipts: receiptsOf(access), existing_account: existing },
          }),
        );
      } catch (refused) {
        if (!failedWith(refused, EXISTING_ACCOUNT_MESSAGE)) throw refused;
        setExisting(true);
      }
    });
  }

  return (
    <SmallDialog title={t("Add member")} isDirty={() => saving || username.trim() !== ""} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={save}>
          <DialogField
            label={t("Username")}
            hint={t("Lowercase letters, digits, dot, dash or underscore. They sign in with it.")}
            name="username"
            value={username}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            invalid={error !== null}
            onChange={(typed) => {
              setUsername(typed);
              setExisting(false);
            }}
          />
          <AccessFields {...access} onChange={(change) => setAccess((current) => ({ ...current, ...change }))} />
          <div role="status">
            {existing ? (
              <p className="inline-notice">
                {t(
                  "{name} already has an account. If this is the person you mean, add them: they keep their password and find this wedding on their Weddings page.",
                  { name: username.trim().toLowerCase() },
                )}
              </p>
            ) : (
              <small className="field-hint">
                {t("They get a temporary password that you send them. They choose their own when they sign in.")}
              </small>
            )}
          </div>
          <ErrorMessage error={error} />
          <DialogActions action={existing ? t("Yes, add them") : t("Add member")} saving={saving} onCancel={close} />
        </form>
      )}
    </SmallDialog>
  );
}
