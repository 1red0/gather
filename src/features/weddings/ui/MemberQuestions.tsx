"use client";

import type { Member } from "@/shared/domain/members";
import { t } from "@/shared/i18n";
import { ConfirmDialog } from "@/shared/ui/SmallDialog";

/** What is asked before it is done to a member. */
export interface MemberQuestion {
  about: "password" | "remove";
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

function RemoveQuestion({ member: { username: name }, ...dialog }: QuestionProps) {
  return (
    <ConfirmDialog
      title={t("Stop the access of {name}?", { name })}
      text={t(
        "They no longer see this wedding. Their account and what they changed in the plan stay. To come back, they need a new invitation.",
      )}
      action={t("Stop their access")}
      danger
      {...dialog}
    />
  );
}

/** The dialog that asks before something is done to a member. */
export function MemberQuestionDialog({
  question: { about, member },
  onConfirm,
  onClose,
}: {
  question: MemberQuestion;
  onConfirm: Record<MemberQuestion["about"], (member: Member) => Promise<void>>;
  onClose: () => void;
}) {
  const dialog = { member, onConfirm: () => onConfirm[about](member), onClose };
  if (about === "password") return <NewPasswordQuestion {...dialog} />;
  return <RemoveQuestion {...dialog} />;
}
