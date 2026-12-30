"use client";

import { useState } from "react";

import { useUndoChange } from "@/shared/hooks/useUndo";
import { t } from "@/shared/i18n";

import { ImportGuestsDialog } from "./ImportGuestsDialog";

/** Opens the list to import. `onChanged` runs after the guests are added, or taken back. */
export function ImportGuestsButton({ onChanged }: { onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const sayAdded = useUndoChange(onChanged);
  return (
    <>
      <button className="button button-secondary" type="button" onClick={() => setOpen(true)}>
        {t("Import a list")}
      </button>
      {open && (
        <ImportGuestsDialog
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
