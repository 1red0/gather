import { t } from "@/shared/i18n";
import { BrandName } from "@/shared/ui/BrandName";
import { PlannerLink } from "@/shared/ui/PlannerLink";

/** The app's name, a link to the dashboard. */
export const Brand = () => (
  <PlannerLink className="brand" href="/dashboard" aria-label={t("Gather home")}>
    <BrandName />
  </PlannerLink>
);
