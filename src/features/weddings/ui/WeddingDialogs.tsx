"use client";

import { StorageLimitDialog, StorageTotalDialog } from "@/features/attachments/ui/StorageDialogs";
import { DownloadDialog, DownloadEverything } from "@/features/records/ui/DownloadEverything";
import type { OwnWeddingLimit } from "@/shared/domain/wedding-limit";
import type { Wedding } from "@/shared/domain/weddings";
import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { ConfirmDialog } from "@/shared/ui/SmallDialog";

import type { StorageLimits } from "../hooks/useStorageLimits";
import type { WeddingActions } from "../hooks/useWeddings";
import { HandOverDialog } from "./HandOverDialog";
import { NameDialog } from "./NameDialog";
import { LimitReachedDialog, NewWeddingDialog } from "./NewWedding";

/** What is asked before something is done to the weddings, or to one of them. */
export type WeddingQuestion =
  | { about: "new" | "total" }
  | { about: "rename" | "download" | "storage" | "cancel" | "handOver" | "leave" | "delete"; wedding: Wedding };

function LeaveDialog({
  wedding,
  onLeave,
  onClose,
}: {
  wedding: Wedding;
  onLeave: () => Promise<void>;
  onClose: () => void;
}) {
  const { isMaster } = usePlanner();
  return (
    <ConfirmDialog
      title={t("Leave {name}?", { name: wedding.name })}
      text={
        isMaster
          ? t("You are no longer one of its members. As the master account you can still open it.")
          : t(
              "You no longer see this wedding. To come back, one of its admins has to add you again. What you changed in the plan stays.",
            )
      }
      action={t("Leave")}
      danger
      onConfirm={onLeave}
      onClose={onClose}
    />
  );
}

/** Cancelling a wedding, or taking that back. */
function CancelDialog({
  wedding,
  onCancel,
  onClose,
}: {
  wedding: Wedding;
  onCancel: (takesPlace: boolean) => Promise<void>;
  onClose: () => void;
}) {
  if (wedding.cancelled_at !== null)
    return (
      <ConfirmDialog
        title={t("Is {name} on again?", { name: wedding.name })}
        text={t("The plan can be changed again, isn't deleted any more, and guests can answer on their links.")}
        action={t("It is on again")}
        onConfirm={() => onCancel(true)}
        onClose={onClose}
      />
    );
  return (
    <ConfirmDialog
      title={t("Cancel {name}?", { name: wedding.name })}
      text={t(
        "Guests who open their link read that the wedding is no longer taking place. For 30 days its members can still see the plan and download it, but not change it. Then it is deleted for everyone. Until then you can take this back.",
      )}
      action={t("Cancel the wedding")}
      keep={t("Go back")}
      danger
      onConfirm={() => onCancel(false)}
      onClose={onClose}
    />
  );
}

/** The dialogs about one wedding: its name, its space, leaving it and deleting it. */
function AboutOne({
  question: { about, wedding },
  actions,
  limits,
  onClose,
}: {
  question: Extract<WeddingQuestion, { wedding: Wedding }>;
  actions: WeddingActions;
  limits: StorageLimits;
  onClose: () => void;
}) {
  if (about === "rename")
    return (
      <NameDialog
        wedding={wedding}
        title={t("Rename the wedding")}
        action={t("Save")}
        onSave={(name) => actions.rename(wedding, name).then(onClose)}
        onClose={onClose}
      />
    );
  if (about === "cancel")
    return (
      <CancelDialog
        wedding={wedding}
        onCancel={(takesPlace) => actions.cancel(wedding, takesPlace).then(onClose)}
        onClose={onClose}
      />
    );
  if (about === "handOver")
    return (
      <HandOverDialog
        wedding={wedding}
        onOffer={(to, name) => actions.offer(wedding, to, name).then(onClose)}
        onClose={onClose}
      />
    );
  if (about === "leave")
    return <LeaveDialog wedding={wedding} onLeave={() => actions.leave(wedding).then(onClose)} onClose={onClose} />;
  if (about === "download") return <DownloadDialog wedding={wedding} onClose={onClose} />;
  if (about === "delete")
    return (
      <NameDialog
        wedding={wedding}
        title={t("Delete {name}?", { name: wedding.name })}
        text={t(
          "Its guests, tables, budget, receipts and history are deleted for everyone, and RSVP links stop working. This can't be undone.",
        )}
        action={t("Delete for good")}
        deleting
        onSave={(name) => actions.remove(wedding, name).then(onClose)}
        onClose={onClose}
      >
        <p className="page-description">{t("Save a copy first, if you may need anything from it later.")}</p>
        <DownloadEverything wedding={wedding} />
      </NameDialog>
    );
  if (!limits.storage) return null;
  return (
    <StorageLimitDialog
      wedding={wedding}
      overview={limits.storage}
      onSave={(mb) => limits.saveLimit(wedding.id, mb).then(onClose)}
      onClose={onClose}
    />
  );
}

/** The dialog for what was asked; it closes once that is done. */
export function WeddingDialogs({
  question,
  actions,
  limits,
  reached,
  onClose,
}: {
  question: WeddingQuestion;
  actions: WeddingActions;
  limits: StorageLimits;
  /** Set once they own as many weddings as they may. */
  reached: OwnWeddingLimit | null;
  onClose: () => void;
}) {
  if ("wedding" in question)
    return <AboutOne question={question} actions={actions} limits={limits} onClose={onClose} />;
  if (question.about === "new")
    return reached ? <LimitReachedDialog limit={reached} onClose={onClose} /> : <NewWeddingDialog onClose={onClose} />;
  if (!limits.storage) return null;
  return (
    <StorageTotalDialog
      overview={limits.storage}
      onSave={(mb) => limits.saveTotal(mb).then(onClose)}
      onClose={onClose}
    />
  );
}
