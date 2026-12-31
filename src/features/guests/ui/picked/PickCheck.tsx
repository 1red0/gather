import type { ApiRecord } from "@/shared/client/api";
import { plainText } from "@/shared/client/format";
import { t } from "@/shared/i18n";

import type { GuestPicks } from "../../hooks/useGuestPicks";

/** The box before a guest's name while several are being picked. */
export const PickCheck = ({ picks, record }: { picks: GuestPicks; record: ApiRecord }) =>
  picks.canPick(record) && (
    <label className="pick-check">
      <input type="checkbox" checked={picks.has(record.id)} onChange={() => picks.toggle(record.id)} />
      <span className="visually-hidden">{t("Pick {name}", { name: plainText(record.name) })}</span>
    </label>
  );
