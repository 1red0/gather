import { t } from "@/shared/i18n";
import { ConfirmDialog } from "@/shared/ui/SmallDialog";

/** Asks before a second guest with the same name: it is mostly the same person, added by both of the couple. */
export const SameNameDialog = ({
  names,
  onConfirm,
  onClose,
}: {
  names: string[];
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) => (
  <ConfirmDialog
    title={t("Already on the list: {names}", { names: names.join(", ") })}
    text={t("If this is somebody else with the same name, add them too.")}
    action={t("Add anyway")}
    onConfirm={onConfirm}
    onClose={onClose}
  />
);
