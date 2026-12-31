"use client";

import { useState } from "react";

import type { NextOwner, Wedding } from "@/shared/domain/weddings";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { useSaving } from "@/shared/hooks/useSaving";
import { t } from "@/shared/i18n";
import { DialogActions } from "@/shared/ui/DialogActions";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Loading } from "@/shared/ui/Loading";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { SmallDialog } from "@/shared/ui/SmallDialog";

import { WeddingNameField } from "./NameDialog";

type OnOffer = (to: NextOwner, name: string) => Promise<void>;

/** What it means, before it is done: only the new owner can give it back. */
function WhatItMeans() {
  const { isMaster } = usePlanner();
  return (
    <p className="page-description">
      {isMaster ? (
        t(
          "They become its owner at once, and one of its admins. Only they can delete the wedding then. The owner before stays an admin.",
        )
      ) : (
        <>
          {t("Once they accept, only they can delete the wedding or give it to someone else. You stay an admin.")}{" "}
          <strong>{t("You can't take it back by yourself.")}</strong>
        </>
      )}
    </p>
  );
}

function OfferForm({
  wedding,
  others,
  onOffer,
  onCancel,
}: {
  wedding: Wedding;
  others: NextOwner[];
  onOffer: OnOffer;
  onCancel: () => void;
}) {
  const { isMaster } = usePlanner();
  const [chosen, setChosen] = useState("");
  const [name, setName] = useState("");
  const next = others.find(({ id }) => String(id) === chosen);
  const { error, saving, submit } = useSaving(async () => next && onOffer(next, name.trim()));
  return (
    <form className="member-form" noValidate onSubmit={submit}>
      <WhatItMeans />
      <label className="form-field">
        <span>{t("Who takes it over")}</span>
        <select value={chosen} onChange={(event) => setChosen(event.target.value)}>
          <option value="">{t("Choose a member")}</option>
          {others.map(({ id, username }) => (
            <option key={id} value={id}>
              {username}
            </option>
          ))}
        </select>
      </label>
      <WeddingNameField confirming={wedding} value={name} onChange={setName} />
      <ErrorMessage error={error} />
      <DialogActions
        action={isMaster ? t("Hand it over") : t("Offer it to them")}
        saving={saving}
        disabled={!next || name.trim() !== wedding.name}
        onCancel={onCancel}
      />
    </form>
  );
}

/** Gives a wedding to another of its members: who, and its name typed as for deleting it. */
export function HandOverDialog({
  wedding,
  onOffer,
  onClose,
}: {
  wedding: Wedding;
  onOffer: OnOffer;
  onClose: () => void;
}) {
  const { data: others, error, reload } = useLoaded<NextOwner[]>(`/api/v1/weddings/${wedding.id}/owner`);
  return (
    <SmallDialog title={t("Hand over {name}", { name: wedding.name })} onClose={onClose}>
      {(close) => {
        if (others === null) return <Loading rows={2} error={error} onRetry={reload} />;
        if (others.length > 0)
          return <OfferForm wedding={wedding} others={others} onOffer={onOffer} onCancel={close} />;
        return (
          <p className="page-description">
            {t(
              "Nobody else in this wedding can take it over yet. Invite someone from the Members page; if they have a temporary password, they first choose their own.",
            )}
          </p>
        );
      }}
    </SmallDialog>
  );
}
