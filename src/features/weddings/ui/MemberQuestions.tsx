"use client";

import type { Member } from "@/shared/domain/members";
import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { ConfirmDialog } from "@/shared/ui/SmallDialog";

/** What is asked before it is done to a member. */
export interface MemberQuestion {
  about: "password" | "owner" | "remove";
  member: Member;
}

interface QuestionProps {
  member: Member;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

function NewPasswordQuestion({ member: { username: name }, ...dialog }: QuestionProps) {
  return (
    <ConfirmDialog
      title={t("New password for {name}", { name })}
      text={t(
        "The old password stops working, {name} is signed out everywhere and a linked Google account is unlinked.",
        { name },
      )}
      action={t("Make a new password")}
      {...dialog}
    />
  );
}

function HandOverQuestion({ member: { username: name }, own, ...dialog }: QuestionProps & { own: boolean }) {
  const { isMaster } = usePlanner();
  return (
    <ConfirmDialog
      title={t("Hand the wedding over to {name}?", { name })}
      text={
        isMaster && !own
          ? t("It becomes theirs with everything in it, and they become an admin. The owner before stays an admin.")
          : t(
              "It becomes theirs with everything in it: only they can delete it or hand it over again. You stay an admin, and you can leave it from the Weddings page.",
            )
      }
      action={t("Hand over")}
      {...dialog}
    />
  );
}

function RemoveQuestion({ member: { username: name }, ...dialog }: QuestionProps) {
  return (
    <ConfirmDialog
      title={t("Remove {name}?", { name })}
      text={t(
        "They no longer see this wedding. Their account and what they changed in the plan stay. To come back, they need a new invitation.",
      )}
      action={t("Remove from the wedding")}
      danger
      {...dialog}
    />
  );
}

/** The dialog that asks before something is done to a member. */
export function MemberQuestionDialog({
  question: { about, member },
  own,
  onConfirm,
  onClose,
}: {
  question: MemberQuestion;
  /** Whether the wedding is this person's. */
  own: boolean;
  onConfirm: Record<MemberQuestion["about"], (member: Member) => Promise<void>>;
  onClose: () => void;
}) {
  const dialog = { member, onConfirm: () => onConfirm[about](member), onClose };
  if (about === "password") return <NewPasswordQuestion {...dialog} />;
  if (about === "owner") return <HandOverQuestion {...dialog} own={own} />;
  return <RemoveQuestion {...dialog} />;
}
