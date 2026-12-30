import type { Guest } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { ConfirmDialog, QuestionDialog } from "@/shared/ui/SmallDialog";

import { findPartner, isCouple } from "../model/pairs";

interface EraseGuestDialogProps {
  guest: Guest;
  guests: Guest[];
  onConfirm: (keepPlusOne: boolean) => Promise<void>;
  onClose: () => void;
}

/** Two who come together: both go, or they are separated and only this one does. */
function ErasePairDialog({ guest, partner, onConfirm, onClose }: EraseGuestDialogProps & { partner: Guest }) {
  return (
    <QuestionDialog
      title={t("Delete {name}?", { name: guest.name })}
      answers={[
        { label: t("Delete both"), danger: true, onPick: () => onConfirm(false) },
        { label: t("Delete only {name}", { name: guest.name }), danger: true, onPick: () => onConfirm(true) },
      ]}
      onClose={onClose}
    >
      <p className="page-description">
        {t(
          "They come with {name}. You can delete both, or separate them and keep {name} on the list, with their answer, seat and RSVP link.",
          { name: partner.name },
        )}
      </p>
      <p className="page-description">
        {t("Everything about whoever is deleted is erased, from the history too. This can't be undone.")}
      </p>
    </QuestionDialog>
  );
}

/** Unlike the rest, a deleted guest is erased from the history too, so this asks first and offers no Undo. */
export function EraseGuestDialog(props: EraseGuestDialogProps) {
  const { guest, guests, onConfirm, onClose } = props;
  // Whoever is linked to them, in either direction.
  const partner = findPartner(guest, guests);
  if (partner && !isCouple(guest.guest_type)) return <ErasePairDialog {...props} partner={partner} />;
  return (
    <ConfirmDialog
      title={t("Delete {name}?", { name: guest.name })}
      text={
        partner
          ? t(
              "{name} is deleted with them. Everything about both is erased, from the history too. This can't be undone.",
              {
                name: partner.name,
              },
            )
          : t("Everything about them is erased, from the history too. This can't be undone.")
      }
      action={t("Delete permanently")}
      danger
      onConfirm={() => onConfirm(false)}
      onClose={onClose}
    />
  );
}
