import { t } from "@/shared/i18n";

import type { TypedSize } from "../../model/room/sizes";

/** A width and a length in metres, typed as people write them. */
export function SizeFields({
  size,
  onChange,
  onBlur,
  separator,
}: {
  size: TypedSize;
  onChange: (size: TypedSize) => void;
  onBlur?: () => void;
  /** Whether a "×" stands between the two. */
  separator?: boolean;
}) {
  return (
    <>
      <label>
        <span>{t("Width (m)")}</span>
        <input
          inputMode="decimal"
          value={size.width}
          onChange={({ target }) => onChange({ ...size, width: target.value })}
          onBlur={onBlur}
        />
      </label>
      {separator && <span aria-hidden="true">×</span>}
      <label>
        <span>{t("Length (m)")}</span>
        <input
          inputMode="decimal"
          value={size.length}
          onChange={({ target }) => onChange({ ...size, length: target.value })}
          onBlur={onBlur}
        />
      </label>
    </>
  );
}
