import { useState } from "react";

import { numberIn } from "../../model/room/sizes";

/** A number to type; saved when the field is left, or with Enter. What isn't a number goes back to what it was. */
export function TypedNumber({
  label,
  shown,
  onSave,
}: {
  label: string;
  /** The number as it is now, as people write it. */
  shown: string;
  onSave: (value: number) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const save = () => {
    const value = numberIn(typed ?? "");
    if (typed?.trim() && typed !== shown && Number.isFinite(value)) onSave(value);
    setTyped(null);
  };
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      value={typed ?? shown}
      maxLength={7}
      onChange={({ target }) => setTyped(target.value)}
      onBlur={save}
      onKeyDown={({ key }) => key === "Enter" && save()}
    />
  );
}
