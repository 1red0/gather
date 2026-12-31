import type { SyntheticEvent } from "react";

import type { ApiRecord } from "@/shared/client/api";
import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { PlannerLink } from "@/shared/ui/PlannerLink";

import type { ResourceConfig } from "../model/resource-config";

/** To everything that was changed about this guest, and by whom. */
export function GuestHistory({
  config,
  record,
  onLeave,
}: {
  config: ResourceConfig;
  record?: ApiRecord | null | undefined;
  /** For a form with something typed in it. */
  onLeave?: ((event: SyntheticEvent) => void) | undefined;
}) {
  if (config.key !== "guests" || !record) return null;
  return (
    <PlannerLink className="guest-history" href={`/history?guest=${record.id}`} {...(onLeave && { onClick: onLeave })}>
      <NavIcon name="history" />
      {t("This guest's history")}
    </PlannerLink>
  );
}
