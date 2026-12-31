"use client";

import { type ReactNode, useState } from "react";

import type { Wedding } from "@/shared/domain/weddings";
import { useSaving } from "@/shared/hooks/useSaving";
import { t } from "@/shared/i18n";
import { DialogActions } from "@/shared/ui/DialogActions";
import { DialogField } from "@/shared/ui/DialogField";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { SmallDialog } from "@/shared/ui/SmallDialog";

/** The longest name a wedding can have. */
export const NAME_LENGTH = 80;

/** Asks for the wedding's name: a new one, or the same again to delete it. */
export function NameDialog({
  wedding,
  title,
  text,
  children,
  action,
  deleting = false,
  onSave,
  onClose,
}: {
  wedding: Wedding;
  title: string;
  text?: string;
  /** Between the text and the field. */
  children?: ReactNode;
  action: string;
  deleting?: boolean;
  onSave: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const before = deleting ? "" : wedding.name;
  const [name, setName] = useState(before);
  const typed = name.trim();
  const isSame = typed === wedding.name;
  const { error, saving, submit } = useSaving(() => onSave(typed));
  return (
    <SmallDialog title={title} isDirty={() => saving || (!deleting && name !== before)} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={submit}>
          {text && <p className="page-description">{text}</p>}
          {children}
          <DialogField
            label={deleting ? t("To confirm, type its name: {name}", { name: wedding.name }) : t("Name")}
            name="name"
            value={name}
            maxLength={NAME_LENGTH}
            autoComplete="off"
            spellCheck={false}
            onChange={setName}
          />
          <ErrorMessage error={error} />
          <DialogActions
            action={action}
            saving={saving}
            disabled={deleting ? !isSame : !typed || isSame}
            danger={deleting}
            onCancel={close}
          />
        </form>
      )}
    </SmallDialog>
  );
}
