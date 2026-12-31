"use client";

import { InvitationSettings } from "@/features/rsvp/ui/InvitationSettings";
import { t } from "@/shared/i18n";
import { PageTitle } from "@/shared/ui/PageTitle";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { SettingsGroup } from "@/shared/ui/SettingsRow";

import { InvitationSending } from "./InvitationSending";

/** What guests get: the invitation their link opens with, and who still has to be sent one. */
export function InvitationPage() {
  const { canEdit, wedding } = usePlanner();
  return (
    <section className="page-content" aria-labelledby="page-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("FOR YOUR GUESTS")}</p>
          <PageTitle id="page-title">{t("The invitation")}</PageTitle>
          <p className="page-description">
            {t("Send each guest their link, and choose the invitation it opens with.")}
          </p>
        </div>
      </div>
      <SettingsGroup
        id="sending"
        icon="link"
        title={t("Send the invitations")}
        description={t("One link for each guest, or for two who come together. They answer on it.")}
      >
        <div className="sending">
          <InvitationSending key={wedding?.id} />
        </div>
      </SettingsGroup>
      {canEdit && wedding && (
        <SettingsGroup
          id="card"
          icon="invitations"
          title={t("How it looks")}
          description={t("The same for all your guests. Links already sent change too.")}
        >
          <InvitationSettings key={wedding.id} />
        </SettingsGroup>
      )}
    </section>
  );
}
