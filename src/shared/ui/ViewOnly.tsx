"use client";

import { createContext, useContext, type ReactNode } from "react";

const ViewOnlyContext = createContext(false);

/** True inside <ViewOnlyFields viewOnly>: show values, let nothing change. */
export function useViewOnly(): boolean {
  return useContext(ViewOnlyContext);
}

/**
 * Wraps a form's fields for view-only accounts. Unlike `<fieldset disabled>`
 * (which also blocks selecting text), fields read `useViewOnly()`: text
 * fields become read-only, so their value can still be selected and copied,
 * and choices (selects, checkboxes, menu buttons) are disabled. Both look
 * locked (see `.form-field` in styles/forms.css).
 */
export function ViewOnlyFields({ viewOnly, children }: { viewOnly: boolean; children: ReactNode }) {
  return (
    <ViewOnlyContext.Provider value={viewOnly}>
      <fieldset className="view-only-fields" data-view-only={viewOnly || undefined}>
        {children}
      </fieldset>
    </ViewOnlyContext.Provider>
  );
}

/**
 * Props that lock a text-like field: read-only (copyable) for view-only
 * accounts, disabled when the value is fixed by a rule (e.g. a table's seats).
 */
export function lockProps(
  viewOnly: boolean,
  disabled = false,
): { readOnly?: true; disabled?: true; "aria-readonly"?: true } {
  if (disabled) return { disabled: true };
  if (viewOnly) return { readOnly: true, "aria-readonly": true };
  return {};
}
