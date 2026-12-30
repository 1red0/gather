"use client";

import { useRef } from "react";

import { t } from "@/shared/i18n";
import { SmallDialog } from "@/shared/ui/SmallDialog";

import { useArranging } from "../../../hooks/useArranging";
import { usePlanSpace } from "../../../hooks/usePlanSpace";
import type { RoomChanges } from "../../../hooks/useRoomChanges";
import type { RoomLayout } from "../../../hooks/useRoomLayout";
import type { LoadedSeating } from "../../../hooks/useSeating";
import type { Layout } from "../../../model/arranging/layouts";
import type { Item } from "../../../model/room/items";
import { tableNumber } from "../../../model/seating";
import { LayoutCards } from "./LayoutCards";
import { LayoutPreview } from "./LayoutPreview";
import { AboutLayouts, ScopePicker } from "./ScopePicker";

/** What the picture shows, in words: also for who can't see it. */
function Legend({ layout: { moving, missing } }: { layout: Layout }) {
  return (
    <p className="arrange-legend" aria-live="polite">
      {moving.size
        ? t("Light green: the tables that would move. The lock: the locked tables.")
        : t("Nothing would move.")}
      {missing.length > 0 && (
        <strong>
          {t("Without a place, left beside the plan: {numbers}.", { numbers: missing.map(tableNumber).join(", ") })}
        </strong>
      )}
    </p>
  );
}

/** Shows ways to lay the tables out, to choose one. Nothing moves until it is kept. */
export function ArrangeDialog({
  seating,
  layout: shown,
  selected,
  changes,
  onClose,
}: {
  seating: LoadedSeating;
  layout: RoomLayout;
  selected: Item | null;
  changes: RoomChanges;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { width, screenHeight } = usePlanSpace(box);
  const arranging = useArranging(seating, shown, selected);
  const { layout } = arranging;
  const {
    room,
    resting: { features },
  } = shown;
  // A long room is at most about half as high as the screen, not as wide as the window.
  const fitting = Math.min(width || 320, (Math.max(260, screenHeight * 0.45) * room.width) / room.length);

  return (
    <SmallDialog title={t("Choose a layout")} className="arrange-dialog" onClose={onClose}>
      {(close) => (
        <>
          <div className="arrange-body">
            <p className="page-description">{t("Nothing moves until you keep it.")}</p>
            <ScopePicker arranging={arranging} />
            <div className="arrange-preview" ref={box}>
              <div style={{ width: fitting }}>
                <LayoutPreview layout={layout} room={room} features={features} width={fitting} />
              </div>
              <Legend layout={layout} />
            </div>
            <LayoutCards arranging={arranging} room={room} features={features} />
            <AboutLayouts arranging={arranging} />
          </div>
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>
              {t("Cancel")}
            </button>
            <button
              className="button button-primary"
              type="button"
              disabled={changes.saving || !layout.changes.length}
              aria-busy={changes.saving}
              onClick={() => void changes.arrange(layout).then((isSaved) => isSaved && close())}
            >
              {t("Keep this layout")}
            </button>
          </div>
        </>
      )}
    </SmallDialog>
  );
}
