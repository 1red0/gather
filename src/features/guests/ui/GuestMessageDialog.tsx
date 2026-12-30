import type { Guest } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { QuestionDialog } from "@/shared/ui/SmallDialog";

/** Asks what happens to the message that came with an answer, before the couple changes that answer by hand. */
export function GuestMessageDialog({
  writers,
  onAnswer,
  onClose,
}: {
  /** Who of the guest and their plus-one left a message. */
  writers: Guest[];
  onAnswer: (keepMessage: boolean) => Promise<void>;
  onClose: () => void;
}) {
  return (
    <QuestionDialog
      title={t("Keep the guest's message?")}
      answers={[
        { label: t("Delete the message"), danger: true, onPick: () => onAnswer(false) },
        { label: t("Keep the message"), onPick: () => onAnswer(true) },
      ]}
      onClose={onClose}
    >
      <p className="page-description">
        {t("It came with the answer you are changing. It may say something you still need, such as an allergy.")}
      </p>
      {writers.map(({ id, name, rsvp_message }) => (
        <figure key={id} className="guest-message-quote">
          <figcaption>{name}</figcaption>
          <blockquote className="guest-message-full">{rsvp_message}</blockquote>
        </figure>
      ))}
    </QuestionDialog>
  );
}
