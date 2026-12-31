"use client";

import { useState } from "react";

import type { Guest } from "@/shared/domain/records";
import { useUndoChange } from "@/shared/hooks/useUndo";
import { t } from "@/shared/i18n";

import { ImportGuestsDialog } from "./ImportGuestsDialog";

/** Opens the list to import. `onChanged` runs after the guests are added, or taken back. */
export function ImportGuestsButton({ guests, onChanged }: { guests: Guest[]; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const sayAdded = useUndoChange(onChanged);
  return (
    <>
      <button className="button button-secondary" type="button" onClick={() => setOpen(true)}>
        {t("Import a list")}
      </button>
      {open && (
        <ImportGuestsDialog
          guests={guests}
          onClose={() => setOpen(false)}
          onImported={(message, changeId) => {
            setOpen(false);
            onChanged();
            sayAdded(message, changeId);
          }}
        />
      )}
    </>
  );
}
