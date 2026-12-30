"use client";

import { useState } from "react";

import { isPast } from "@/shared/client/format";
import type { OwnWeddingLimit } from "@/shared/domain/wedding-limit";
import { useSaving } from "@/shared/hooks/useSaving";
import { t } from "@/shared/i18n";
import { DialogActions } from "@/shared/ui/DialogActions";
import { DialogField } from "@/shared/ui/DialogField";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { SmallDialog } from "@/shared/ui/SmallDialog";

import { makeWedding } from "../hooks/useEnterWedding";
import { NAME_LENGTH } from "./NameDialog";

/** In place of the form, so nobody fills it in to be refused. */
export function LimitReachedDialog({
  limit: { limit, contact_email },
  onClose,
}: {
  limit: OwnWeddingLimit;
  onClose: () => void;
}) {
  return (
    <SmallDialog title={t("New wedding")} onClose={onClose}>
      {(close) => (
        <div className="member-form">
          <p className="page-description">
            {t(
              "Your account has reached its limit of weddings ({n}). To make another, delete one or make another of its members the owner.",
              { n: limit ?? 0 },
            )}
          </p>
          <p className="storage-more">
            {contact_email ? (
              <>
                {t("Need more weddings? Write to")}{" "}
                <a href={`mailto:${contact_email}?subject=${encodeURIComponent(t("More weddings"))}`}>
                  {contact_email}
                </a>
              </>
            ) : (
              t("Need more weddings? Ask whoever runs the app.")
            )}
          </p>
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>
              {t("Close")}
            </button>
          </div>
        </div>
      )}
    </SmallDialog>
  );
}

/** Names a new wedding, and opens it once it is made. */
export function NewWeddingDialog({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const unnamed = !name.trim();
  const { error, saving, submit } = useSaving(async () => {
    if (unnamed) throw new Error(t("Give the wedding a name."));
    await makeWedding(name, date || null);
  });
  return (
    <SmallDialog title={t("New wedding")} isDirty={() => saving || !unnamed || date !== ""} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={submit}>
          <DialogField
            label={t("Name")}
            hint={t("For example the couple's names. Guests don't see it.")}
            name="name"
            value={name}
            maxLength={NAME_LENGTH}
            autoComplete="off"
            invalid={error !== null && unnamed}
            onChange={setName}
          />
          <DialogField
            label={t("Date")}
            hint={
              isPast(date)
                ? t("This day has passed. Is the date right?")
                : t("You can set or change it later, on the event page.")
            }
            name="date"
            type="date"
            value={date}
            onChange={setDate}
          />
          <ErrorMessage error={error} />
          <DialogActions action={t("Create")} saving={saving} onCancel={close} />
        </form>
      )}
    </SmallDialog>
  );
}
