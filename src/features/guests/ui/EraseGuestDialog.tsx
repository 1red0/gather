import type { Guest } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { ConfirmDialog } from "@/shared/ui/SmallDialog";

import { findPartner } from "../model/pairs";

/** Unlike the rest, a deleted guest is erased from the history too, so this asks first and offers no Undo. */
export function EraseGuestDialog({
  guest,
  guests,
  onConfirm,
  onClose,
}: {
  guest: Guest;
  guests: Guest[];
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  // Whoever is linked to them, in either direction, goes along.
  const partner = findPartner(guest, guests);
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
      onConfirm={onConfirm}
      onClose={onClose}
    />
  );
}
