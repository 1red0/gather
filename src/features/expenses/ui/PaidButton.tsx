"use client";

import { useState } from "react";
import { createPortal } from "react-dom";

import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";

import type { ToPay } from "../model/record-paid";
import { PaidDialog } from "./PaidDialog";

/** "I paid", beside something that is due; nothing for someone who can't write it down. */
export function PaidButton({ toPay, onSaved }: { toPay: ToPay; onSaved: () => void }) {
  const { canEdit } = usePlanner();
  const [open, setOpen] = useState(false);
  if (!canEdit) return null;
  return (
    <>
      <button
        type="button"
        className="button button-secondary paid-button"
        aria-label={t("I paid: {name}", { name: toPay.line.item })}
        onClick={() => setOpen(true)}
      >
        {t("I paid")}
      </button>
      {/* In the page's body, or the row it stands in would style the window too. */}
      {open &&
        createPortal(<PaidDialog toPay={toPay} onSaved={onSaved} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}
