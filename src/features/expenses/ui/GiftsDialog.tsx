"use client";

import { useRef, useState } from "react";

import { GuestCombobox } from "@/features/guests/ui/GuestCombobox";
import { formatAmount } from "@/shared/client/money";
import type { Guest, PlannerData } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { NavIcon } from "@/shared/ui/Icons";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { SmallDialog } from "@/shared/ui/SmallDialog";

import { useEnvelopes, type Envelope } from "../hooks/useEnvelopes";
import { envelopesTotal, giftGivers, giftText } from "../model/gift-entry";
import { AmountFields } from "./AmountFields";

/** What is known about whoever is picked, before the envelope is added to it. */
function holderHint(holder: Guest | undefined, pickedId: string): string {
  if (!holder) return t("A couple gives one gift: pick either of them.");
  const before = giftText(holder);
  if (before) return t("{name} has {gift} already. This envelope is added to it.", { name: holder.name, gift: before });
  return String(holder.id) === pickedId ? "" : t("Kept as one gift, on {name}.", { name: holder.name });
}

/** The envelopes written down so far, the last one first. */
function SavedEnvelopes({
  saved,
  busy,
  onUndo,
}: {
  saved: Envelope[];
  busy: boolean;
  onUndo: (one: Envelope) => void;
}) {
  return (
    <div className="envelopes">
      <p role="status">
        {saved.length > 0 &&
          tn(saved.length, "{n} envelope written down: {total}", "{n} envelopes written down: {total}", {
            total: giftText(envelopesTotal(saved)),
          })}
      </p>
      <ul>
        {saved.map((one) => (
          <li key={one.key}>
            <span>{one.name}</span>
            <strong>{formatAmount(one.amount, one.currency)}</strong>
            {one.changeId !== null && (
              <button
                className="link-button"
                type="button"
                disabled={busy}
                aria-label={t("Undo the gift of {name}", { name: one.name })}
                onClick={() => onUndo(one)}
              >
                {t("Undo")}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function EnvelopesForm({ guests, onSaved, close }: { guests: Guest[]; onSaved: () => void; close: () => void }) {
  const formRef = useRef<HTMLFormElement>(null);
  const { typed, change, holder, saved, busy, error, save, undo } = useEnvelopes(guests, onSaved);
  const toName = () => formRef.current?.querySelector<HTMLElement>('[role="combobox"]')?.focus();

  return (
    <form
      ref={formRef}
      className="member-form"
      noValidate
      onSubmit={async (event) => {
        event.preventDefault();
        if (await save()) setTimeout(toName);
      }}
    >
      <GuestCombobox
        // Empty again for the next envelope.
        key={saved.length}
        label={t("Name on the envelope")}
        guests={giftGivers(guests)}
        value={typed.guestId}
        onChange={(guestId) => change({ guestId })}
        hint={holderHint(holder, typed.guestId)}
      />
      <AmountFields typed={typed} onChange={change} />
      <ErrorMessage error={error} />
      <div className="link-dialog-actions">
        <button className="button button-secondary" type="button" onClick={close}>
          {t("Close")}
        </button>
        <button className="button button-primary" type="submit" disabled={busy} aria-busy={busy}>
          {t("Save and go on")}
        </button>
      </div>
      <SavedEnvelopes
        saved={saved}
        busy={busy}
        onUndo={async (one) => {
          if (await undo(one)) setTimeout(toName);
        }}
      />
    </form>
  );
}

/** Opens the quick list for writing down the envelopes, one after another. */
export function GiftsButton({ data, onSaved }: { data: PlannerData | null; onSaved: () => void }) {
  const { canEdit } = usePlanner();
  const [open, setOpen] = useState(false);
  if (!canEdit) return null;
  const guests = data?.guests ?? [];
  return (
    <>
      <button
        className="button button-secondary"
        type="button"
        disabled={giftGivers(guests).length === 0}
        onClick={() => setOpen(true)}
      >
        <NavIcon name="favors" />
        {t("Write down gifts")}
      </button>
      {open && (
        <SmallDialog title={t("Gifts, one after another")} onClose={() => setOpen(false)}>
          {(close) => <EnvelopesForm guests={guests} onSaved={onSaved} close={close} />}
        </SmallDialog>
      )}
    </>
  );
}
