import { t } from "@/shared/i18n";
import { PlannerLink } from "@/shared/ui/PlannerLink";

/** The app's name, a link to the dashboard. */
export const Brand = () => (
  <PlannerLink className="brand" href="/dashboard" aria-label={t("Gather home")}>
    <span className="brand-mark" aria-hidden="true">
      G
    </span>
    <span className="brand-name">
      gather<span>.</span>
    </span>
  </PlannerLink>
);
