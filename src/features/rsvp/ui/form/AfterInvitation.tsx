import dynamic from "next/dynamic";
import type { ReactNode, Ref } from "react";

import type { InvitationDesign } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";

/** Loaded only for a wedding that has an invitation. */
const FormMotif = dynamic(() => import("../art/form-motif").then((module) => module.FormMotif), { ssr: false });

/** The card; after an invitation it carries something of its drawing on its top edge. `onAgain` goes back to it. */
export const AfterInvitation = ({
  design,
  page,
  onAgain,
  children,
}: {
  design: InvitationDesign | undefined;
  page: Ref<HTMLDivElement>;
  onAgain?: (() => void) | undefined;
  children: ReactNode;
}) => (
  <div ref={page} className="rsvp-after-invitation">
    {design && <FormMotif design={design} />}
    {children}
    {onAgain && (
      <button className="button button-quiet" type="button" onClick={onAgain}>
        {t("See the invitation again")}
      </button>
    )}
  </div>
);
