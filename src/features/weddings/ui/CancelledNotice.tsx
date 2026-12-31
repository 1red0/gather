"use client";

import Link from "next/link";

import { formatDate } from "@/shared/client/format";
import { t } from "@/shared/i18n";

import { deletedOn } from "../model/wedding-list";

/** Over every page of a cancelled wedding: why nothing can be changed, and until when it is there. */
export function CancelledNotice({ cancelledAt }: { cancelledAt: number | null }) {
  if (cancelledAt === null) return null;
  return (
    <div className="page-content page-top no-print">
      <p className="inline-notice is-quiet" role="status">
        {t("This wedding was cancelled. Its plan can be seen and downloaded until {date}, then it is deleted.", {
          date: formatDate(deletedOn(cancelledAt)),
        })}{" "}
        <Link href="/weddings">{t("Weddings")}</Link>
      </p>
    </div>
  );
}
