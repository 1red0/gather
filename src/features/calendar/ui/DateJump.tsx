"use client";

import { useState, type ChangeEvent } from "react";

import { t } from "@/shared/i18n";

/** Goes straight to any day, typed or taken from the browser's own picker. */
export function DateJump({ day, onPick }: { day: string; onPick: (day: string) => void }) {
  // A date being typed goes through others on its way ("0002" for "2027"): it is kept here until it is one to show.
  const [typed, setTyped] = useState<string | null>(null);

  function change({ target }: ChangeEvent<HTMLInputElement>) {
    if (!target.value || !target.validity.valid) return setTyped(target.value);
    setTyped(null);
    onPick(target.value);
  }

  return (
    <label className="form-field calendar-jump">
      <span className="visually-hidden">{t("Go to date")}</span>
      <input
        type="date"
        min="1900-01-01"
        max="2199-12-31"
        value={typed ?? day}
        onChange={change}
        onBlur={() => setTyped(null)}
      />
    </label>
  );
}
