import { useState } from "react";

import { t } from "@/shared/i18n";
import { useToast } from "@/shared/ui/Toast";

import { roomSizeIn, typedSize } from "../../model/room/sizes";
import type { Room } from "../../model/room/types";
import { SizeFields } from "./SizeFields";

export function RoomSizeForm({
  room,
  saving,
  onSave,
  onClose,
}: {
  room: Room;
  saving: boolean;
  /** Tells whether the size was saved. */
  onSave: (size: Room) => Promise<boolean>;
  onClose: () => void;
}) {
  const showToast = useToast();
  const [typed, setTyped] = useState(() => typedSize(room));

  async function save() {
    const size = roomSizeIn(typed);
    if (!size) return showToast(t("The room must be between 3 and 200 metres on each side."), true);
    if (await onSave(size)) onClose();
  }

  return (
    <form
      className="room-size-form no-print"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <SizeFields size={typed} onChange={setTyped} separator />
      <button className="button button-primary" type="submit" disabled={saving}>
        {t("Save")}
      </button>
      <button className="button button-secondary" type="button" onClick={onClose}>
        {t("Cancel")}
      </button>
    </form>
  );
}
