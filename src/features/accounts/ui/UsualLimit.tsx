"use client";

import { useState } from "react";

import { MAX_WEDDINGS_PER_ACCOUNT } from "@/shared/domain/wedding-limit";
import { t, tn } from "@/shared/i18n";
import { NumberDialog } from "@/shared/ui/NumberDialog";

/** Says how many weddings an account can have, and changes it for every account without a limit of its own. */
export function UsualLimit({
  limit,
  onSave,
}: {
  limit: number;
  onSave: (limit: number, before: number) => Promise<void>;
}) {
  const [changing, setChanging] = useState(false);
  const close = () => setChanging(false);
  return (
    <div className="accounts-limit">
      <p>
        {tn(
          limit,
          "An account can have at most {n} wedding of its own, unless you give it another limit.",
          "An account can have at most {n} weddings of its own, unless you give it another limit.",
        )}
      </p>
      <button className="button button-secondary" type="button" onClick={() => setChanging(true)}>
        {t("Change the usual limit")}
      </button>
      {changing && (
        <NumberDialog
          title={t("Usual limit of weddings")}
          label={t("Weddings per account, at most")}
          hint={t("For every account without a limit of its own. Nobody loses a wedding they have; you have no limit.")}
          before={limit}
          max={MAX_WEDDINGS_PER_ACCOUNT}
          onSave={(typed) => onSave(typed, limit).then(close)}
          onClose={close}
        />
      )}
    </div>
  );
}
