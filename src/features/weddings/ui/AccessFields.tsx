"use client";

import { type Member, receiptsOf } from "@/shared/domain/members";
import { t } from "@/shared/i18n";

const ROLE_HINT: Record<Member["role"], string> = {
  admin: "Edits everything and manages members.",
  editor: "Edits everything, but can't manage members.",
  viewer: "Sees everything, changes nothing.",
};

/** What an account may do, as fields of the add form and of each row. */
export function AccessFields({
  role,
  receipts,
  roleLocked = false,
  roleHint,
  disabled = false,
  onChange,
}: {
  role: Member["role"];
  receipts: Member["receipts"];
  /** Your own access, or that of the wedding's owner. */
  roleLocked?: boolean;
  /** Why it is locked. */
  roleHint?: string;
  disabled?: boolean;
  onChange: (change: Partial<Pick<Member, "role" | "receipts">>) => void;
}) {
  const locked = disabled || role === "admin";
  const allowed = receiptsOf({ role, receipts });
  return (
    <>
      <label className="form-field">
        <span>{t("Role")}</span>
        <select
          value={role}
          disabled={roleLocked || disabled}
          onChange={(event) => onChange({ role: event.target.value as Member["role"] })}
        >
          <option value="admin">{t("Admin")}</option>
          <option value="editor">{t("Editor")}</option>
          <option value="viewer">{t("Viewer")}</option>
        </select>
        <small className="field-hint">{roleLocked ? roleHint : t(ROLE_HINT[role])}</small>
      </label>
      <div className="member-receipts">
        <label className="form-field checkbox-field">
          <input
            type="checkbox"
            checked={allowed !== "none"}
            disabled={locked}
            onChange={(event) => onChange({ receipts: event.target.checked ? "see" : "none" })}
          />
          <span>{t("Can see receipts")}</span>
        </label>
        <label className="form-field checkbox-field">
          <input
            type="checkbox"
            checked={allowed === "manage"}
            disabled={locked || role === "viewer"}
            onChange={(event) => onChange({ receipts: event.target.checked ? "manage" : "see" })}
          />
          <span>{t("Can add and remove receipts")}</span>
        </label>
      </div>
    </>
  );
}
