import { t } from "@/shared/i18n";
import { BrandName } from "@/shared/ui/BrandName";
import { PlannerLink } from "@/shared/ui/PlannerLink";

/** The app's name, a link to the dashboard. */
export const Brand = () => (
  <PlannerLink className="brand" href="/dashboard">
    <BrandName />
    <span className="visually-hidden">{t("To the home page")}</span>
  </PlannerLink>
);
