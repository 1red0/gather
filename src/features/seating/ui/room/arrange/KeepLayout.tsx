import { t } from "@/shared/i18n";

import type { RoomChanges } from "../../../hooks/useRoomChanges";
import type { Layout } from "../../../model/arranging/layouts";

/** Leaves the plan as it was, or saves the layout that is shown. */
export const KeepLayout = ({
  layout,
  changes: { saving, arrange },
  onClose,
}: {
  layout: Layout;
  changes: RoomChanges;
  onClose: () => void;
}) => (
  <div className="link-dialog-actions">
    <button className="button button-secondary" type="button" onClick={onClose}>
      {t("Cancel")}
    </button>
    <button
      className="button button-primary"
      type="button"
      disabled={saving || !layout.changes.length}
      aria-busy={saving}
      onClick={() => void arrange(layout).then((isSaved) => isSaved && onClose())}
    >
      {t("Keep this layout")}
    </button>
  </div>
);
