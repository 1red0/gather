"use client";

import { type Access, budgetOf, receiptsOf } from "@/shared/domain/members";
import { t } from "@/shared/i18n";

const ROLE_HINT: Record<Access["role"], string> = {
  admin: "Edits everything and manages members.",
  editor: "Edits everything, but can't manage members.",
  viewer: "Sees the plan, changes nothing.",
};

/** What an account may do, as fields of the add form and of each row. */
export function AccessFields({
  role,
  receipts,
  budget,
  roleLocked = false,
  roleHint,
  disabled = false,
  onChange,
}: Access & {
  /** Your own access, or that of the wedding's owner. */
  roleLocked?: boolean;
  /** Why it is locked. */
  roleHint?: string;
  disabled?: boolean;
  onChange: (change: Partial<Access>) => void;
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
          onChange={(event) => onChange({ role: event.target.value as Access["role"] })}
        >
          <option value="admin">{t("Admin")}</option>
          <option value="editor">{t("Editor")}</option>
          <option value="viewer">{t("Viewer")}</option>
        </select>
        <small className="field-hint">{roleLocked ? roleHint : t(ROLE_HINT[role])}</small>
      </label>
      <div className="member-permissions">
        <label className="form-field checkbox-field">
          <input
            type="checkbox"
            checked={budgetOf({ role, budget }) === "see"}
            disabled={locked}
            onChange={(event) => onChange({ budget: event.target.checked ? "see" : "none" })}
          />
          <span>{t("Can see the budget and gifts")}</span>
        </label>
        {budgetOf({ role, budget }) === "none" && (
          <small className="field-hint">
            {t("Prices, payments, the budget and the guests' gifts are hidden from them everywhere.")}
          </small>
        )}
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
