"use client";

import { useEffect, useState } from "react";

import { leaveFor } from "@/shared/client/leave";
import { onRefused } from "@/shared/client/page-wedding";
import { t } from "@/shared/i18n";
import { QuestionDialog } from "@/shared/ui/SmallDialog";

/** Says that the open wedding is no longer theirs, over the page that still shows it. `name` is null when it was gone before it loaded. */
export function LostWedding({ name }: { name: string | null }) {
  const [isLost, setLost] = useState(false);
  useEffect(() => onRefused((refused) => refused === "wedding" && setLost(true)), []);
  if (!isLost) return null;
  return (
    <QuestionDialog
      title={name ? t("You no longer have access to {name}", { name }) : t("You no longer have access to this wedding")}
      answers={[{ label: t("Go to your weddings"), onPick: () => leaveFor("/weddings") }]}
      keep={t("Stay on this page")}
      onClose={() => setLost(false)}
    >
      <p className="page-description">
        {t(
          "Someone took you out of it, or it was deleted. Talk to one of its admins. What you typed here can't be saved, but you can still copy it.",
        )}
      </p>
    </QuestionDialog>
  );
}
